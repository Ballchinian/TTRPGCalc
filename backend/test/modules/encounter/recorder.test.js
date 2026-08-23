import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { draftPlan, conditionsAppliedBy } from "../../../modules/encounter/plan/recorder.js";
import { makeCatalog } from "../../../modules/encounter/catalog.js";

/*
    A played fight becomes a draft list. The thing being tested is that it drafts rather than records:
    what survives is the set of actions and the reasons they fired, not the order they sat in, because
    an order cannot survive a thousand divergent runs.
*/

const rapier = {
    name: "Rapier", category: "weapon", group: "sword",
    traits: [{ name: "attack" }, { name: "finesse" }],
    outcomes: { success: { effects: [{ type: "damage", damageType: "piercing" }] } },
};
const catalog = makeCatalog({ weapons: [rapier] });

const swashbuckler = { feature: "swashbuckler", style: "braggart", config: { preciseStrike: 2 } };
const barbarian = { feature: "barbarian", config: { rageDamage: 2, rageTempHP: 12 } };

const take = (actionName, overrides = {}) => ({
    round: 1, actionName, actionType: "global_action", answers: {}, actionsLeftBefore: 3, ...overrides,
});
const strike = (overrides = {}) => take("Rapier", { actionType: "weapon", ...overrides });

const draft = (takes, classOption = swashbuckler) => draftPlan(takes, { catalog, classOption });
const idsOf = (result) => result.plan.lines.map(l => l.id);
const lineNamed = (result, id) => result.plan.lines.find(l => l.id === id);

//--- what the drafter reads off an action ---

describe("the conditions an action applies", () => {
    test("a roll-based action's conditions are read across all its outcomes, once each", () => {
        const applied = conditionsAppliedBy({
            outcomes: {
                criticalSuccess: { effects: [{ type: "addCondition", condition: "frightened", adjustBy: 2 }] },
                success: { effects: [{ type: "addCondition", condition: "frightened", adjustBy: 1 }] },
            },
        });
        assert.deepEqual(applied, [{ slug: "frightened", subject: "target" }]);
    });

    test("an automatic action's are read off its effects, and self-targeting is recognised", () => {
        const applied = conditionsAppliedBy({
            effects: [{ type: "addCondition", condition: "rage", target: "activeActor" }],
        });
        assert.deepEqual(applied, [{ slug: "rage", subject: "self" }]);
    });

    test("an action that applies nothing has no gate to offer", () => {
        assert.deepEqual(conditionsAppliedBy(rapier), []);
    });
});

//--- the gates, derived rather than named ---

describe("the gate that explains why an action fired", () => {
    test("Demoralize is gated on the target not already being frightened", () => {
        const result = draft([take("Demoralize")]);
        assert.deepEqual(lineNamed(result, "demoralize").when,
            [{ subject: "target", test: "lacksCondition", arg: "frightened" }]);
    });

    test("Rage is gated on not already raging, which is the actor rather than the target", () => {
        const result = draft([take("Rage")], barbarian);
        assert.deepEqual(lineNamed(result, "rage").when,
            [{ subject: "self", test: "lacksCondition", arg: "rage" }]);
    });

    test("a rider needing a resource is gated on holding it", () => {
        const result = draft([strike({ answers: { strikeRider: "finisher" } })]);
        assert.deepEqual(lineNamed(result, "rapier").when,
            [{ subject: "self", test: "hasCondition", arg: "panache" }]);
    });

    test("a plain Strike gets no gate, because nothing about the state explains it", () => {
        assert.deepEqual(draft([strike(), strike({ round: 2 })]).plan.lines[0].when, []);
    });

    test("only one gate is attached, never two ANDed together", () => {
        //Two gates would be a narrower line than anything actually observed
        const result = draft([take("Demoralize"), take("Demoralize", { round: 2 })]);
        assert.equal(lineNamed(result, "demoralize").when.length, 1);
    });
});

//--- drafting, not recording ---

describe("what survives the playing", () => {
    test("each distinct action becomes one line, in the order first taken", () => {
        const result = draft([take("Demoralize"), strike(), strike({ round: 2 }), take("Demoralize", { round: 3 })]);
        assert.deepEqual(idsOf(result), ["demoralize", "rapier"]);
    });

    test("the same action with different answers is two lines, because they are two decisions", () => {
        const result = draft([
            strike({ answers: { strikeRider: "finisher" } }),
            strike({ answers: { strikeRider: "normal" } }),
        ]);
        assert.equal(result.plan.lines.length, 2);
    });

    test("a self-targeting action targets self rather than the weakest enemy", () => {
        assert.equal(lineNamed(draft([take("Rage")], barbarian), "rage").targeting, "self");
    });

    test("the answers given at the table ride onto the line", () => {
        const result = draft([strike({ answers: { strikeRider: "preciseStrike", grip: "two" } })]);
        assert.deepEqual(lineNamed(result, "rapier").answers, { strikeRider: "preciseStrike", grip: "two" });
    });

    test("it says it is a draft", () => {
        assert.equal(draft([strike()]).draft, true);
    });
});

//--- the round clause, which is a position in disguise ---

describe("a round clause is the last resort", () => {
    test("an action taken once in round 1 with nothing else to explain it gets one, and is flagged", () => {
        const result = draft([strike()]);
        assert.deepEqual(lineNamed(result, "rapier").when, [{ subject: "run", test: "roundIs", value: 1 }]);
        assert.ok(result.notes.some(n => n.lineId === "rapier" && /a guess/.test(n.note)));
    });

    test("an action with a state gate never gets one, even taken once in round 1", () => {
        const result = draft([take("Demoralize")]);
        assert.ok(!lineNamed(result, "demoralize").when.some(c => c.test === "roundIs"));
    });

    test("an action taken in several rounds never gets one", () => {
        const result = draft([strike(), strike({ round: 2 })]);
        assert.deepEqual(lineNamed(result, "rapier").when, []);
    });
});

//--- what it declines to decide ---

describe("what is offered rather than applied", () => {
    test("once is never set by the drafter, only suggested", () => {
        const result = draft([strike(), strike({ round: 2 })]);
        assert.equal(lineNamed(result, "rapier").once, null);
    });

    test("an action only ever taken last is noted rather than gated", () => {
        const result = draft([
            strike({ answers: { strikeRider: "finisher" }, actionsLeftBefore: 1 }),
            strike({ answers: { strikeRider: "finisher" }, actionsLeftBefore: 1, round: 2 }),
        ]);
        assert.ok(result.notes.some(n => /actionsLeftAtMost/.test(n.note)));
        assert.ok(!lineNamed(result, "rapier").when.some(c => c.test === "actionsLeftAtMost"));
    });

    test("targeting is not inferred from who happened to be there", () => {
        //One fight against one creature says nothing about who you would have picked
        const result = draft([strike(), strike({ round: 2 })]);
        assert.ok(result.notes.some(n => /cannot say who you would have picked/.test(n.note)));
    });

    test("an empty fight drafts an empty plan rather than failing", () => {
        assert.deepEqual(draft([]).plan.lines, []);
    });
});
