import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { replayDiff, replayProblems } from "../../../modules/encounter/plan/replay.js";
import { runOnce } from "../../../modules/encounter/run.js";
import { makeCatalog } from "../../../modules/encounter/catalog.js";
import { normaliseScenario } from "../../../modules/encounter/scenario.js";
import { normaliseLine } from "../../../modules/encounter/plan/select.js";
import { combatantsFor } from "../../../modules/encounter/combatant.js";

/*
    The plan, replayed against the fight it came from.

    Most of these run a fight first and then hand its own trace back as though a player had recorded
    it, which is the only way to have a fight and a recording of it that are known to agree. What is
    being tested is not that the engine is deterministic, which run.test.js already pins: it is that
    the drafted plan reaches the same decisions the fight did, and that when it does not, the diff says
    which decision and why in terms the author can act on.
*/

const rapier = {
    _id: "w1", name: "Rapier", category: "weapon", group: "sword", type: "roll", targetType: "single",
    traits: [{ name: "attack" }, { name: "finesse" }],
    check: { actorStat: "dexHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 4 }, multiplier: 2 }] },
        success: { text: "", effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 4 }, multiplier: 1 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
};
const club = { ...rapier, _id: "w2", name: "Club", group: "club", traits: [{ name: "attack" }] };
const catalog = makeCatalog({ weapons: [rapier, club] });

const sheet = (id, name, hp, ac) => ({
    _id: id, characterName: name, level: 4,
    stats: {
        attributes: { ac, dc: 20, hp, str: 4, strHit: 14, dexHit: 12 },
        saves: { fortitude: 11, reflex: 9, will: 8 }, perception: 10,
    },
    resistances: [], weaknesses: [], immunities: [], classOption: null,
});

const charactersById = {
    "c-valeros": sheet("c-valeros", "Valeros", 60, 21),
    "c-ogre": sheet("c-ogre", "Ogre", 50, 19),
    "c-goblin": sheet("c-goblin", "Goblin", 24, 16),
};
const sourceOf = { striker: "c-valeros", "foe-1": "c-ogre", "foe-2": "c-goblin" };

const strikeLine = (overrides = {}) => normaliseLine({
    id: "rapier", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP", ...overrides,
});
const strikePlan = { lines: [strikeLine()] };

const scenarioOf = (overrides = {}) => normaliseScenario({
    name: "one on one", seed: 11, runs: 1, roundCap: 10,
    heroes: [{ id: "striker", characterId: "c-valeros", plan: strikePlan }],
    foes: [{ id: "foe-1", characterId: "c-ogre", plan: strikePlan }],
    ...overrides,
});

const catalogs = { striker: catalog, "foe-1": catalog, "foe-2": catalog };

const replay = (scenario, takes) => replayDiff({ scenario, charactersById, catalogsBySlot: catalogs, takes });

/*
    A played fight, as the recorder would have written it down. In a run a creature's id is its slot's,
    so the two id spaces coincide here; a real recording carries clocked ids and the sourceIDs are what
    join them back to the slots.
*/
function recordingOf(scenario) {
    const { combatants } = combatantsFor({ scenario, charactersById });
    const plansBySlot = Object.fromEntries(
        [...scenario.heroes, ...scenario.foes].map(slot => [slot.id, slot.plan]),
    );
    const record = runOnce({ scenario, combatants, plansBySlot, catalogsBySlot: catalogs, trace: true });
    return (record.trace ?? []).map(step => ({
        round: step.round,
        actorId: step.actorId,
        actorSourceID: sourceOf[step.slotId],
        actionName: step.action.name,
        actionType: step.action.type,
        answers: step.answers,
        bonuses: { offensive: {}, defensive: {} },
        targetIds: step.targetSlotIds,
        targetSourceIDs: step.targetSlotIds.map(slot => sourceOf[slot]),
        outcomes: step.outcomes,
        actionsLeftBefore: 3,
    }));
}

//A recording written by hand, for the fights that are easier to state than to play
const take = ({
    round = 1, slot = "striker", name = "Rapier", type = "weapon",
    answers = {}, targets = ["foe-1"], outcomes = { "foe-1": "success" },
} = {}) => ({
    round, actorId: slot, actorSourceID: sourceOf[slot], actionName: name, actionType: type,
    answers, bonuses: { offensive: {}, defensive: {} },
    targetIds: targets, targetSourceIDs: targets.map(t => sourceOf[t]),
    outcomes, actionsLeftBefore: 3,
});

//--- the claim the whole thing exists to make ---

describe("a plan replays the fight it was drafted from", () => {
    test("every decision the two fights share is the same decision", () => {
        const scenario = scenarioOf();
        const takes = recordingOf(scenario);
        assert.ok(takes.length > 3, "the fixture fight should be long enough to be worth diffing");

        //Drafted from the recording rather than handed over, which is the case this exists for
        const blank = scenarioOf({
            heroes: [{ id: "striker", characterId: "c-valeros" }],
            foes: [{ id: "foe-1", characterId: "c-ogre" }],
        });
        const result = replay(blank, takes);

        assert.equal(result.ran, true);
        assert.equal(result.decisionsMatched, true, JSON.stringify(result.steps.find(s => !s.matched)));
        assert.deepEqual(result.drafted.sort(), ["foe-1", "striker"]);
    });

    test("an authored plan that is the fight's own plan replays it too", () => {
        const scenario = scenarioOf();
        const result = replay(scenario, recordingOf(scenario));
        assert.equal(result.decisionsMatched, true);
        //Nothing was drafted, so a divergence here would be the author's rather than the drafter's
        assert.deepEqual(result.drafted, []);
    });

    test("the replay is itself reproducible, or a diff could not be argued with", () => {
        const scenario = scenarioOf();
        const takes = recordingOf(scenario);
        const shape = (r) => r.steps.map(s => `${s.replayed?.slotId}:${s.replayed?.action?.name}:${s.matched}`);
        assert.deepEqual(shape(replay(scenario, takes)), shape(replay(scenario, takes)));
    });
});

//--- the pinning, which is what stops the dice being a reason two fights differ ---

describe("the dice are pinned to what the fight rolled", () => {
    test("each replayed step is applied at the degree the recording says it came to", () => {
        const scenario = scenarioOf();
        const takes = recordingOf(scenario);
        const result = replay(scenario, takes);

        const shared = result.steps.filter(s => s.recorded && s.replayed);
        assert.ok(shared.length > 0);
        for (const step of shared) {
            assert.deepEqual(step.replayed.outcomes, step.recorded.outcomes, `step ${step.index}`);
            assert.ok(step.replayed.pinnedTo, `step ${step.index} should have been pinned`);
        }
    });

    /*
        A recording made before the degrees were kept is still replayable, and says so rather than
        quietly rolling fresh dice under a diff that reads as though it had not.
    */
    test("a recording with no degrees in it is replayed rolled, and the caveat names how many", () => {
        const takes = recordingOf(scenarioOf()).map(({ outcomes, ...rest }) => rest);
        const result = replay(scenarioOf(), takes);
        assert.ok(result.caveats.some(c => /did not keep the degree they rolled/.test(c)), result.caveats.join("\n"));
    });

    test("damage not being pinned is said out loud, because it is why a tail can differ", () => {
        const result = replay(scenarioOf(), recordingOf(scenarioOf()));
        assert.ok(result.caveats.some(c => /damage is not pinned/.test(c)));
    });
});

//--- what a divergence is, and how it reads ---

describe("what the plan did that the player did not", () => {
    test("a different action is named as both of itself", () => {
        const scenario = scenarioOf();
        const takes = [take({ name: "Club" }), take({ name: "Club" })];
        const result = replay(scenario, takes);

        assert.equal(result.decisionsMatched, false);
        assert.equal(result.decisionDivergedAt, 0);
        assert.equal(result.steps[0].kind, "action");
        assert.match(result.steps[0].why, /took Club and the plan takes Rapier/);
    });

    /*
        The check the action name cannot make, and the one the mode exists for. A Finisher and a plain
        Strike are one weapon answered two ways, so a draft that lost the answer replays as an ordinary
        Strike with the right name on it and nothing about the action would say so.
    */
    test("the same action answered differently is a divergence, and the answer is named", () => {
        const takes = [take({ answers: { grip: "two" } })];
        const result = replay(scenarioOf(), takes);

        assert.equal(result.steps[0].kind, "answers");
        assert.match(result.steps[0].why, /grip was "two" and is now null/);
    });

    test("the same action on a different creature is a divergence", () => {
        const scenario = scenarioOf({
            foes: [
                { id: "foe-1", characterId: "c-ogre", plan: strikePlan },
                { id: "foe-2", characterId: "c-goblin", plan: { lines: [] } },
            ],
        });
        //lowestHP is the fewest hit points rather than the weakest, so it picks the goblin; the fight hit the ogre
        const takes = [take({ targets: ["foe-1"] })];
        const result = replay(scenario, takes);

        assert.equal(result.steps[0].kind, "targets");
        assert.match(result.steps[0].why, /foe-1 in the fight, foe-2 in the replay/);
    });

    test("a plan with nothing legal in it is a fight the plan had no answer for", () => {
        const never = { lines: [strikeLine({ when: [{ subject: "self", test: "hasCondition", arg: "panache" }] })] };
        const scenario = scenarioOf({
            heroes: [{ id: "striker", characterId: "c-valeros", plan: never }],
            foes: [{ id: "foe-1", characterId: "c-ogre", plan: { lines: [] } }],
        });
        const result = replay(scenario, [take(), take()]);

        assert.equal(result.took, 0);
        assert.equal(result.steps[0].kind, "missing");
        assert.match(result.steps[0].why, /the plan had nothing left to do/);
    });

    /*
        Everything after the first divergence is two fights that have already parted, so the finding is
        the first one and the rest are its consequences.
    */
    test("the first divergence is the finding, and it is reported as one index", () => {
        const takes = [take(), take({ name: "Club" }), take({ name: "Club" })];
        const result = replay(scenarioOf(), takes);
        assert.equal(result.decisionDivergedAt, 1);
        assert.equal(result.steps[0].matched, true);
    });
});

//--- the premises the replay holds still ---

describe("what the replay refuses to let vary", () => {
    /*
        Initiative is the recording's rather than a fresh roll. An order rolled again reorders every
        step after the first, and the diff would report a whole fight as divergent for a reason that
        has nothing to do with the plan. Asserted both ways round, so it cannot pass by agreeing with
        whatever the seed happened to roll.
    */
    test("the creatures act in the order the recording says they did", () => {
        const scenario = scenarioOf({ foes: [{ id: "foe-1", characterId: "c-ogre", plan: strikePlan }] });

        const heroFirst = replay(scenario, [take({ slot: "striker" }), take({ slot: "foe-1", targets: ["striker"], outcomes: { striker: "success" } })]);
        assert.equal(heroFirst.steps[0].replayed.slotId, "striker");

        const foeFirst = replay(scenario, [take({ slot: "foe-1", targets: ["striker"], outcomes: { striker: "success" } }), take({ slot: "striker" })]);
        assert.equal(foeFirst.steps[0].replayed.slotId, "foe-1");
    });

    test("a fight longer than the scenario's round cap is compared rather than cut off at it", () => {
        const scenario = scenarioOf({ roundCap: 1 });
        const takes = [take({ round: 1 }), take({ round: 2 }), take({ round: 3 })];
        const result = replay(scenario, takes);
        assert.ok(result.took >= 3, `the replay stopped after ${result.took} steps`);
    });

    test("a recording that starts mid-fight is replayed from the top, and says so", () => {
        const result = replay(scenarioOf(), [take({ round: 4 }), take({ round: 5 })]);
        assert.ok(result.caveats.some(c => /starts in round 4/.test(c)), result.caveats.join("\n"));
    });

    /*
        An assumption drawn at a coin flip is a second reason two fights can differ, and it is not the
        plan. A replay cannot fix that from here, so it names it.
    */
    test("an assumption left to chance is named as a reason a divergence might not be the plan's", () => {
        const result = replay(scenarioOf({ assumptions: { flanking: { striker: 0.5 } } }), [take()]);
        assert.ok(result.caveats.some(c => /flanking is drawn at 0.5/.test(c)), result.caveats.join("\n"));
    });
});

//--- what it refuses ---

describe("a replay that cannot mean anything is refused", () => {
    test("nothing recorded is nothing to replay against", () => {
        assert.deepEqual(replayProblems({ scenario: scenarioOf(), takes: [] }),
            ["nothing was recorded, so there is no fight to replay against"]);
        assert.equal(replay(scenarioOf(), []).ran, false);
    });

    test("a creature in the recording that is not in the scenario is named", () => {
        const strangers = replayProblems({
            scenario: scenarioOf(),
            takes: [take({ targets: ["foe-2"], outcomes: { "foe-2": "success" } })],
        });
        assert.ok(strangers.some(p => /not in the scenario: c-goblin/.test(p)), strangers.join("\n"));
    });

    /*
        Two slots holding one sheet is a fight against two identical ogres, and the recording cannot say
        which of them acted. Guessing would report a divergence in the plan for a reason that is
        entirely the replay's own.
    */
    test("two slots holding the same character refuse the replay rather than guessing", () => {
        const twins = scenarioOf({
            foes: [
                { id: "foe-1", characterId: "c-ogre", plan: strikePlan },
                { id: "foe-2", characterId: "c-ogre", plan: strikePlan },
            ],
        });
        const result = replay(twins, [take()]);
        assert.equal(result.ran, false);
        assert.ok(result.problems.some(p => /cannot tell which of them acted/.test(p)), result.problems.join("\n"));
    });

    test("a drafted plan is refused on the same terms an authored one is", () => {
        //A bonus that is not a number reaches the resolver as one and leaves it as NaN
        const blank = scenarioOf({
            heroes: [{ id: "striker", characterId: "c-valeros" }],
            foes: [{ id: "foe-1", characterId: "c-ogre", plan: strikePlan }],
        });
        const bad = [{ ...take(), bonuses: { offensive: { weapon: { attack: { status: "big" } } } } }];
        const result = replay(blank, bad);
        assert.equal(result.ran, false);
        assert.ok(result.problems.some(p => /is not a number/.test(p)), result.problems.join("\n"));
    });

    test("a slot with nobody in it refuses rather than replaying shorthanded", () => {
        const result = replayDiff({
            scenario: scenarioOf(),
            charactersById: { "c-valeros": charactersById["c-valeros"] },
            catalogsBySlot: catalogs,
            takes: [take()],
        });
        assert.equal(result.ran, false);
        assert.ok(result.problems.some(p => /foe-1/.test(p)));
    });
});

//--- what it hands back about the draft ---

describe("what a replay says about the drafter", () => {
    test("the plans it drafted are named, so a clean diff is not read as a clean author", () => {
        const blank = scenarioOf({
            heroes: [{ id: "striker", characterId: "c-valeros" }],
            foes: [{ id: "foe-1", characterId: "c-ogre", plan: strikePlan }],
        });
        const result = replay(blank, recordingOf(scenarioOf()));
        assert.deepEqual(result.drafted, ["striker"]);
        assert.ok(result.caveats.some(c => /drafted from this fight rather than written/.test(c)));
    });

    test("the drafter's own notes ride along, attached to the slot they are about", () => {
        const blank = scenarioOf({
            heroes: [{ id: "striker", characterId: "c-valeros" }],
            foes: [{ id: "foe-1", characterId: "c-ogre", plan: strikePlan }],
        });
        const result = replay(blank, [take(), take({ round: 2 })]);
        assert.ok(result.notes.length > 0);
        assert.ok(result.notes.every(n => n.slotId === "striker"));
    });

    test("what the replayed fight came to is reported, and is not what was compared", () => {
        const result = replay(scenarioOf(), recordingOf(scenarioOf()));
        assert.ok(result.run.rounds >= 1);
        assert.ok(typeof result.run.outcome === "string");
    });
});
