import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { selectLine, planProblems, normaliseLine, lineKey } from "../../../modules/encounter/plan/select.js";
import { clauseHolds, guardHolds, clauseProblem } from "../../../modules/encounter/plan/clauses.js";
import { resolveTargets, targetingProblem } from "../../../modules/encounter/plan/targeting.js";
import { makeCatalog } from "../../../modules/encounter/catalog.js";

/*
    The authoring language. A plan is read top to bottom every time the actor has an action to spend,
    and the first line whose action is legal and whose guard holds is the one that fires.

    The cases that matter are the ones a recorded sequence could not survive: the target died, the
    resource is gone, the option is spent. Under a list each of those is the next line down.
*/

const rapier = {
    name: "Rapier", category: "weapon", group: "sword",
    traits: [{ name: "attack" }, { name: "finesse" }],
    outcomes: { success: { effects: [{ type: "damage", damageType: "piercing" }] } },
};
const catalog = makeCatalog({ weapons: [rapier] });

const swash = (overrides = {}) => ({
    id: "h1", slotId: "striker", name: "Swash", side: "hero",
    classOption: { feature: "swashbuckler", style: "braggart", config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } } },
    effects: [], spentRiders: [], mapAttacks: 0, actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, attributes: { ac: 21 } },
    _firedThisTurn: new Set(), _firedThisEncounter: new Set(),
    ...overrides,
});

const goblin = (overrides = {}) => ({
    id: "f1", slotId: "foe-1", name: "Goblin", side: "foe", effects: [],
    actionsRemaining: [true, true, true], mapAttacks: 0,
    stats: { currentHealth: 30, maxHealth: 30, attributes: { ac: 18 } },
    ...overrides,
});

const panache = [{ slug: "panache", value: 1, duration: { type: "manual" } }];

const stateOf = (combatants, extra = {}) => ({ combatants, round: 1, ...extra });

const line = (id, extra = {}) => normaliseLine({
    id, action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP", ...extra,
});

const demoralize = (id, extra = {}) => normaliseLine({
    id, action: { name: "Demoralize", type: "global_action" }, targeting: "lowestHP", ...extra,
});

const pick = (lines, actor, combatants, passedOver) =>
    selectLine({ plan: { lines }, state: stateOf(combatants), actor, catalog, passedOver });

//A row in the line table is addressed by the slot that read the list as well as by the line
const key = (lineId) => lineKey("striker", lineId);

//--- the read itself ---

describe("reading the list", () => {
    test("the first line whose guard holds is the one that fires", () => {
        const actor = swash({ effects: panache });
        const lines = [
            line("finisher", { answers: { strikeRider: "finisher" }, when: [{ subject: "self", test: "hasCondition", arg: "panache" }] }),
            line("plain", { answers: { strikeRider: "normal" } }),
        ];
        assert.equal(pick(lines, actor, [actor, goblin()]).line.id, "finisher");
    });

    test("a guard that fails hands the action to the next line down, which is the fallback", () => {
        const actor = swash();
        const lines = [
            line("finisher", { answers: { strikeRider: "finisher" }, when: [{ subject: "self", test: "hasCondition", arg: "panache" }] }),
            line("plain", { answers: { strikeRider: "normal" } }),
        ];
        assert.equal(pick(lines, actor, [actor, goblin()]).line.id, "plain");
    });

    test("an illegal line is passed over even with its guard holding", () => {
        //Panache is up, so the guard holds, but two actions are gone and Vicious Swing wants two
        const fighter = swash({
            classOption: { feature: "fighter", config: { powerAttackDice: { numRolled: 1, diceRolled: 8 } } },
            actionsRemaining: [false, false, true],
        });
        const lines = [
            normaliseLine({ id: "vicious", action: { name: "Rapier", type: "weapon" }, answers: { strikeRider: "powerAttack" } }),
            line("plain", { answers: { strikeRider: "normal" } }),
        ];
        assert.equal(pick(lines, fighter, [fighter, goblin()]).line.id, "plain");
    });

    test("nothing legal wanting doing returns nothing, and the turn ends", () => {
        const actor = swash({ actionsRemaining: [false, false, false] });
        assert.equal(pick([line("plain", { answers: { strikeRider: "normal" } })], actor, [actor, goblin()]), null);
    });

    test("a line aimed at a dead creature is passed over rather than aimed at a corpse", () => {
        const actor = swash();
        const dead = goblin({ stats: { currentHealth: 0, maxHealth: 30 } });
        assert.equal(pick([line("strike")], actor, [actor, dead]), null);
    });
});

//--- once ---

describe("the once flag", () => {
    test("a perTurn line fires once and is spent for the rest of the turn", () => {
        const actor = swash();
        const lines = [demoralize("rage", { once: "perTurn" }), line("plain", { answers: { strikeRider: "normal" } })];
        assert.equal(pick(lines, actor, [actor, goblin()]).line.id, "rage");
        actor._firedThisTurn.add("rage");
        assert.equal(pick(lines, actor, [actor, goblin()]).line.id, "plain");
    });

    test("a perEncounter line does not come back next turn either", () => {
        const actor = swash({ _firedThisEncounter: new Set(["once"]) });
        const lines = [demoralize("once", { once: "perEncounter" }), line("plain", { answers: { strikeRider: "normal" } })];
        assert.equal(pick(lines, actor, [actor, goblin()]).line.id, "plain");
    });

    test("being spent is counted separately from being illegal or guarded out", () => {
        const actor = swash({ _firedThisTurn: new Set(["once"]) });
        const passedOver = {};
        pick([demoralize("once", { once: "perTurn" }), line("plain", { answers: { strikeRider: "normal" } })], actor, [actor, goblin()], passedOver);
        assert.deepEqual(passedOver[key("once")], { spent: 1, illegal: 0, guardFailed: 0, unanswered: 0 });
    });
});

//--- the rule that a plan never gets a silent default ---

describe("an unanswered question holds the line back", () => {
    test("a Strike with a rider available and no answer is refused, not defaulted", () => {
        const actor = swash({ effects: panache });
        const passedOver = {};
        const chosen = pick([line("nothing-said"), line("plain", { answers: { strikeRider: "normal" } })], actor, [actor, goblin()], passedOver);
        assert.equal(chosen.line.id, "plain");
        assert.equal(passedOver[key("nothing-said")].unanswered, 1);
    });

    test("the same line with the answer on it fires", () => {
        const actor = swash({ effects: panache });
        assert.equal(pick([line("answered", { answers: { strikeRider: "preciseStrike" } })], actor, [actor, goblin()]).line.id, "answered");
    });

    test("a Strike with no rider available needs no answer", () => {
        const actor = swash();
        assert.equal(pick([line("bare")], actor, [actor, goblin()]).line.id, "bare");
    });
});

//--- the line table's own numbers ---

test("the sink records why each line above the one that fired did not", () => {
    const actor = swash();
    const passedOver = {};
    const lines = [
        line("finisher", { answers: { strikeRider: "finisher" }, when: [{ subject: "self", test: "hasCondition", arg: "panache" }] }),
        line("plain", { answers: { strikeRider: "normal" } }),
    ];
    pick(lines, actor, [actor, goblin()], passedOver);
    //No panache: the rider is not on offer at all, so it is illegal rather than guarded out
    assert.equal(passedOver[key("finisher")].illegal, 1);
    assert.equal(passedOver[key("plain")], undefined, "the line that fired is not passed over");
});

//--- clauses ---

describe("clauses", () => {
    const ctx = (actor, targets = [], state = {}) => ({ actor, targets, state: stateOf([actor, ...targets], state) });

    test("a condition on the actor, and its absence", () => {
        const withIt = swash({ effects: panache });
        assert.equal(clauseHolds({ subject: "self", test: "hasCondition", arg: "panache" }, ctx(withIt)), true);
        assert.equal(clauseHolds({ subject: "self", test: "lacksCondition", arg: "panache" }, ctx(swash())), true);
    });

    test("a condition on the target reads the target, not the actor", () => {
        const scared = goblin({ effects: [{ slug: "frightened", value: 2 }] });
        assert.equal(clauseHolds({ subject: "target", test: "conditionAtLeast", arg: "frightened", value: 2 }, ctx(swash(), [scared])), true);
        assert.equal(clauseHolds({ subject: "target", test: "conditionAtLeast", arg: "frightened", value: 3 }, ctx(swash(), [scared])), false);
    });

    test("the action economy, which a finisher plan cannot be written without", () => {
        const last = swash({ actionsRemaining: [false, false, true] });
        assert.equal(clauseHolds({ subject: "self", test: "actionsLeftAtMost", value: 1 }, ctx(last)), true);
        assert.equal(clauseHolds({ subject: "self", test: "actionsLeftAtMost", value: 1 }, ctx(swash())), false);
    });

    test("hit points as a fraction, so the same line works for a boss and a minion", () => {
        const hurt = swash({ stats: { currentHealth: 10, maxHealth: 40 } });
        assert.equal(clauseHolds({ subject: "self", test: "hpFractionBelow", value: 0.5 }, ctx(hurt)), true);
        assert.equal(clauseHolds({ subject: "self", test: "hpFractionBelow", value: 0.2 }, ctx(hurt)), false);
    });

    test("an untracked resource pool never holds a line back", () => {
        assert.equal(clauseHolds({ subject: "self", test: "resourceAtLeast", arg: "focus", value: 1 }, ctx(swash())), true);
    });

    test("a tracked pool does", () => {
        const spent = swash({ resources: { focus: { max: 1, current: 0 }, slots: {} } });
        assert.equal(clauseHolds({ subject: "self", test: "resourceAtLeast", arg: "focus", value: 1 }, ctx(spent)), false);
    });

    test("the round, and how many are still standing", () => {
        const actor = swash();
        const state = stateOf([actor, goblin(), goblin({ id: "f2" })], { round: 3 });
        assert.equal(clauseHolds({ subject: "run", test: "roundAtLeast", value: 3 }, { actor, targets: [], state }), true);
        assert.equal(clauseHolds({ subject: "run", test: "enemiesStanding", value: 2 }, { actor, targets: [], state }), true);
        assert.equal(clauseHolds({ subject: "run", test: "enemiesStanding", value: 3 }, { actor, targets: [], state }), false);
    });

    test("all the clauses on a line are ANDed, and an empty list is always", () => {
        const actor = swash({ effects: panache });
        const both = [{ subject: "self", test: "hasCondition", arg: "panache" }, { subject: "self", test: "mapIndexIs", value: 0 }];
        assert.equal(guardHolds(both, ctx(actor)), true);
        assert.equal(guardHolds([...both, { subject: "self", test: "mapIndexIs", value: 2 }], ctx(actor)), false);
        assert.equal(guardHolds([], ctx(actor)), true);
    });

    test("a test this engine does not know holds the line back rather than firing it", () => {
        assert.equal(clauseHolds({ subject: "self", test: "vibes", arg: "good" }, ctx(swash())), false);
    });
});

//--- targeting ---

describe("targeting", () => {
    const actor = swash();
    //Deliberately disagreeing: f1 is lower on count, f2 is lower as a fraction and easier to hit
    const weak = goblin({ id: "f1", stats: { currentHealth: 10, maxHealth: 20, attributes: { ac: 18 } } });
    const tough = goblin({ id: "f2", slotId: "foe-2", stats: { currentHealth: 30, maxHealth: 200, attributes: { ac: 14 } } });
    const state = (extra = {}) => stateOf([actor, weak, tough], extra);
    const aim = (rule, extra = {}) => resolveTargets(rule, { state: state(extra), actor }).map(c => c.id);

    test("lowest hit points picks the one nearest to dropping by count", () => {
        assert.deepEqual(aim("lowestHP"), ["f1"]);
    });

    test("lowest fraction picks the one nearest to dropping by proportion", () => {
        //f1 is on 10 of 20 and f2 on 30 of 200, so the fraction says f2 where the count said f1
        assert.deepEqual(aim("lowestHPFraction"), ["f2"]);
    });

    test("lowest AC picks the easiest to hit", () => {
        assert.deepEqual(aim("lowestAC"), ["f2"]);
    });

    test("whoever hit hardest reads what the run has recorded", () => {
        assert.deepEqual(aim("highestDamageDealt", { damageByActor: { f2: 30, f1: 4 } }), ["f2"]);
    });

    test("whoever hit me last, falling back when nobody has yet", () => {
        assert.deepEqual(aim("mostRecentAttacker", { lastAttackerOf: { h1: "f2" } }), ["f2"]);
        assert.deepEqual(aim("mostRecentAttacker"), ["f1"]);
    });

    test("all enemies is everyone still up", () => {
        assert.deepEqual(aim("allEnemies"), ["f1", "f2"]);
    });

    test("nothing ever aims at a corpse", () => {
        const dead = goblin({ id: "f1", stats: { currentHealth: 0, maxHealth: 20 } });
        const withDead = stateOf([actor, dead, tough]);
        assert.deepEqual(resolveTargets("lowestHP", { state: withDead, actor }).map(c => c.id), ["f2"]);
    });

    test("a named slot is addressed by slot, so it survives the occupant being swapped", () => {
        assert.deepEqual(aim({ rule: "namedSlot", slotId: "foe-1" }), ["f1"]);
    });

    test("the marked creature is found by the slug the class registry actually uses", () => {
        //Written as "hunted prey" first, which is not the slug and made this test pass on a bug
        const ranger = swash({ classOption: { feature: "ranger", config: { precisionDie: { numRolled: 1, diceRolled: 8 } } } });
        const marked = goblin({ id: "f2", slotId: "foe-2", effects: [{ slug: "hunted-prey", value: 1 }] });
        const s = stateOf([ranger, weak, marked]);
        assert.deepEqual(resolveTargets("currentPrey", { state: s, actor: ranger }).map(c => c.id), ["f2"]);
    });

    test("a class whose rider marks nothing falls back rather than aiming at nobody", () => {
        const marked = goblin({ id: "f2", slotId: "foe-2", effects: [{ slug: "hunted-prey", value: 1 }] });
        const s = stateOf([actor, weak, marked]);
        //The swashbuckler has no target-marking rider, so the mark on f2 means nothing to it
        assert.deepEqual(resolveTargets("currentPrey", { state: s, actor }).map(c => c.id), ["f1"]);
    });

    test("a random pick is reproducible from the run's own stream", () => {
        const rng = { for: () => ({ next: () => 0.99 }) };
        assert.deepEqual(aim("randomEnemy", { rng }), ["f2"]);
    });
});

//--- what the editor refuses ---

describe("what a plan has to be before it is stored", () => {
    const ok = { id: "a", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP" };

    test("a good plan has nothing wrong with it", () => {
        assert.deepEqual(planProblems({ lines: [normaliseLine(ok)] }, { catalog }), []);
    });

    test("a plan with no lines is called out rather than stored", () => {
        assert.ok(planProblems({ lines: [] }).some(p => /does nothing/.test(p)));
    });

    test("two lines sharing an id would make the readout unreadable", () => {
        const problems = planProblems({ lines: [normaliseLine(ok), normaliseLine({ ...ok })] }, { catalog });
        assert.ok(problems.some(p => /share the id/.test(p)));
    });

    test("an action the catalog does not hold is caught before a thousand runs are spent on it", () => {
        const problems = planProblems({ lines: [normaliseLine({ ...ok, action: { name: "Greataxe", type: "weapon" } })] }, { catalog });
        assert.ok(problems.some(p => /Greataxe/.test(p)));
    });

    test("an unknown targeting rule or clause is named", () => {
        const bad = normaliseLine({ ...ok, targeting: "whoeverLooksAtMeFunny", when: [{ subject: "self", test: "vibes" }] });
        const problems = planProblems({ lines: [bad] }, { catalog });
        assert.ok(problems.some(p => /whoeverLooksAtMeFunny/.test(p)));
        assert.ok(problems.some(p => /vibes/.test(p)));
    });

    test("a guard on the last line is flagged, because some turns will end with actions unspent", () => {
        const guarded = normaliseLine({ ...ok, when: [{ subject: "self", test: "hasCondition", arg: "panache" }] });
        assert.ok(planProblems({ lines: [guarded] }, { catalog }).some(p => /actions unspent/.test(p)));
    });

    test("targetingProblem and clauseProblem say what is wrong on their own", () => {
        assert.equal(targetingProblem("lowestHP"), null);
        assert.match(targetingProblem({ rule: "namedSlot" }), /name a slot/);
        assert.equal(clauseProblem({ subject: "self", test: "hasCondition", arg: "panache" }), null);
        assert.match(clauseProblem({ subject: "self", test: "conditionAtLeast", arg: "frightened" }), /needs a number/);
    });
});

test("normaliseLine fills in everything an editor can leave off", () => {
    const filled = normaliseLine({ id: "a", action: { name: "Rapier", type: "weapon" } });
    assert.equal(filled.targeting, "lowestHP");
    assert.deepEqual(filled.when, []);
    assert.equal(filled.once, null);
    assert.equal(filled.onIllegal, "skip");
    assert.deepEqual(filled.bonuses, { offensive: {}, defensive: {} });
});

/*
    The bonuses are the one input on a line that nothing else in the app keeps: battleSession is not
    saved with a battle and the recap holds results rather than requests. A line that loses them on the
    way into storage resolves as a weaker action in every run, and looks exactly like a correct one.
*/
describe("the bonuses a line was recorded with", () => {
    const withBonuses = {
        id: "a", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP",
        bonuses: { offensive: { weapon: { attack: { status: 1 } } }, defensive: { "s-f1": { ac: { circumstance: -2 } } } },
    };

    test("survive being normalised into a stored plan", () => {
        const filled = normaliseLine(withBonuses);
        assert.deepEqual(filled.bonuses, withBonuses.bonuses);
    });

    test("are not something a plan is refused for carrying", () => {
        assert.deepEqual(planProblems({ lines: [normaliseLine(withBonuses)] }, { catalog }), []);
    });

    test("a bonus that is not a number is named by where it sits, not left to become a NaN", () => {
        const bad = normaliseLine({ ...withBonuses, bonuses: { offensive: { weapon: { attack: { status: "two" } } }, defensive: {} } });
        const problems = planProblems({ lines: [bad] }, { catalog });
        assert.ok(problems.some(p => /bonuses.offensive.weapon.attack.status is not a number/.test(p)), problems.join("; "));
    });
});
