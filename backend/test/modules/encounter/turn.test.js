import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { applyEffectsToChar, manageOffGuard } from "../../../modules/encounter/commit.ts";
import { endTurn, endRound, startTurn, takeObviousAction, spendActions, syncOffGuard } from "../../../modules/encounter/turn.ts";

/*
    The store's own tests, moved onto the engine before the store is moved onto it. They are the safety
    net for the whole of phase 3: everything here passed against frontend/src/store/battleStore.js
    first, so anything that fails here is the move breaking a rule rather than a rule being wrong.

    PF2e hangs persistent damage, its recovery flat check and the step-down of frightened and clumsy on
    the end of the affected creature's own turn. The round end picks up whoever the order never reached.
*/

const character = (overrides = {}) => ({
    id: "c1", sourceID: "src-1", name: "Goblin", side: "foe", level: 3,
    effects: [], offGuardSources: [], mapAttacks: 0, spentRiders: [], turnEndedRound: null,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    resistances: [], weaknesses: [], immunities: [],
    ...overrides,
});

const hero = (overrides = {}) => character({ id: "h1", name: "Valeros", side: "hero", ...overrides });
const foe = (overrides = {}) => character({ id: "f1", ...overrides });

const burning = (value = 5, dc) => ({
    slug: "persistent fire", value, damageType: "fire",
    duration: { type: "flatCheck", ...(dc ? { dc } : {}) },
});
const scared = (value = 3) => ({ slug: "frightened", value, duration: { type: "decrement" } });

//A stream that always shows the same face, so a recovery check is decided rather than rolled
const fixedRng = (face) => ({ for: () => ({ d20: () => face, next: () => (face - 1) / 20, int: () => face }) });
const ALWAYS_FAILS = fixedRng(1);
const ALWAYS_RECOVERS = fixedRng(20);

const find = (combatants, id) => combatants.find(c => c.id === id);
const hpOf = (combatants, id) => find(combatants, id).stats.currentHealth;

const turnEnd = (combatants, opts = {}) =>
    endTurn({ combatants, round: 1, actorId: "h1", rng: ALWAYS_FAILS, ...opts });
const roundEnd = (combatants, opts = {}) =>
    endRound({ combatants, round: 1, rng: ALWAYS_FAILS, ...opts });

describe("ending a turn", () => {
    test("its persistent damage lands", () => {
        const { combatants } = turnEnd([hero({ effects: [burning(5)] }), foe()]);
        assert.equal(hpOf(combatants, "h1"), 35);
    });

    test("its frightened steps down", () => {
        const { combatants } = turnEnd([hero({ effects: [scared(3)] }), foe()]);
        assert.equal(find(combatants, "h1").effects[0].value, 2);
    });

    test("a frightened 1 falls off rather than sitting at zero", () => {
        const { combatants } = turnEnd([hero({ effects: [scared(1)] }), foe()]);
        assert.deepEqual(find(combatants, "h1").effects, []);
    });

    test("a passing recovery check clears the condition, after its damage has landed", () => {
        const { combatants, flatChecks } = turnEnd([hero({ effects: [burning(5)] }), foe()], { rng: ALWAYS_RECOVERS });
        assert.equal(hpOf(combatants, "h1"), 35, "the damage still landed");
        assert.deepEqual(find(combatants, "h1").effects, []);
        assert.equal(flatChecks[0].recovered, true);
        assert.equal(flatChecks[0].charName, "Valeros");
    });

    test("a failing check leaves it burning", () => {
        const { combatants, flatChecks } = turnEnd([hero({ effects: [burning(5)] }), foe()]);
        assert.equal(find(combatants, "h1").effects.length, 1);
        assert.equal(flatChecks[0].recovered, false);
    });

    test("a custom recovery DC is respected", () => {
        //A DC 20 check is not met by the 19 this stream shows
        const { flatChecks } = turnEnd([hero({ effects: [burning(5, 20)] }), foe()], { rng: fixedRng(19) });
        assert.equal(flatChecks[0].dc, 20);
        assert.equal(flatChecks[0].recovered, false);
    });

    test("nobody else ticks with it", () => {
        const { combatants } = turnEnd([hero(), foe({ effects: [burning(5), scared(3)] })]);
        assert.equal(hpOf(combatants, "f1"), 40);
        assert.equal(find(combatants, "f1").effects.find(e => e.slug === "frightened").value, 3);
    });

    test("the turn's own conditions clear from everyone, not only the creature leaving", () => {
        const fleeting = { slug: "off-guard", value: 1, duration: { type: "currentTurn" } };
        const { combatants } = turnEnd([hero({ effects: [fleeting] }), foe({ effects: [fleeting] })]);
        assert.deepEqual(find(combatants, "h1").effects, []);
        assert.deepEqual(find(combatants, "f1").effects, []);
    });

    test("nothing ticks when automatic tracking is off", () => {
        const { combatants } = turnEnd([hero({ effects: [burning(5), scared(3)] }), foe()], {
            settings: { autoDecrementConditions: false },
        });
        assert.equal(hpOf(combatants, "h1"), 40);
        assert.equal(find(combatants, "h1").effects.find(e => e.slug === "frightened").value, 3);
    });
});

describe("the boundary between a turn end and a round end", () => {
    test("a creature that took its turn is left alone by the round end", () => {
        const afterTurn = turnEnd([hero({ effects: [burning(5)] }), foe()]).combatants;
        const { combatants } = roundEnd(afterTurn);
        assert.equal(hpOf(combatants, "h1"), 35, "the burn landed once, not twice");
    });

    test("a creature the order never reached is swept up by the round end", () => {
        const { combatants } = roundEnd([hero(), foe({ effects: [burning(5)] })]);
        assert.equal(hpOf(combatants, "f1"), 35);
    });

    test("the stamp is cleared by the round end, so the next round ticks again", () => {
        const afterTurn = turnEnd([hero({ effects: [burning(5)] }), foe()]).combatants;
        const afterRound = roundEnd(afterTurn).combatants;
        assert.equal(find(afterRound, "h1").turnEndedRound, null);
        const nextRound = endTurn({ combatants: afterRound, round: 2, actorId: "h1", rng: ALWAYS_FAILS }).combatants;
        assert.equal(hpOf(nextRound, "h1"), 30);
    });

    test("ending the same turn twice in one round ticks once", () => {
        const once = turnEnd([hero({ effects: [burning(5)] }), foe()]).combatants;
        const twice = turnEnd(once).combatants;
        assert.equal(hpOf(twice, "h1"), 35);
    });

    test("both sets of recovery checks are reported when a round ends on a turn", () => {
        const both = [hero({ effects: [burning(5)] }), foe({ effects: [burning(3)] })];
        const fromTurn = turnEnd(both);
        const fromRound = roundEnd(fromTurn.combatants);
        assert.equal(fromTurn.flatChecks.length, 1);
        assert.equal(fromRound.flatChecks.length, 1, "the creature the turn missed rolls at the round end");
    });
});

describe("what a round end resets", () => {
    test("it advances the round", () => {
        assert.equal(roundEnd([hero(), foe()]).round, 2);
    });

    test("everyone gets their actions back and the attack penalty clears", () => {
        const spent = hero({ actionsRemaining: [false, false, false], mapAttacks: 2, spentRiders: ["trait:flourish"] });
        const { combatants } = roundEnd([spent, foe()]);
        assert.deepEqual(find(combatants, "h1").actionsRemaining, [true, true, true]);
        assert.equal(find(combatants, "h1").mapAttacks, 0);
        assert.deepEqual(find(combatants, "h1").spentRiders, []);
    });

    test("both parties tick in the same round end", () => {
        const { combatants } = roundEnd([hero({ effects: [burning(5)] }), foe({ effects: [burning(3)] })]);
        assert.equal(hpOf(combatants, "h1"), 35);
        assert.equal(hpOf(combatants, "f1"), 37);
    });
});

describe("durations at the round end", () => {
    const withEffect = (effect) => roundEnd([hero({ effects: [effect] }), foe()]).combatants;
    const effectsOf = (effect) => find(withEffect(effect), "h1").effects;

    test("a counted duration loses a round and survives while it has one left", () => {
        const left = effectsOf({ slug: "slowed", value: 1, duration: { type: "rounds", remaining: 2 } });
        assert.equal(left[0].duration.remaining, 1);
    });

    test("a counted duration on its last round falls off", () => {
        assert.deepEqual(effectsOf({ slug: "quickened", value: 1, duration: { type: "rounds", remaining: 1 } }), []);
    });

    test("an end-of-round condition is always gone by the next round", () => {
        assert.deepEqual(effectsOf({ slug: "quickened", value: 1, duration: { type: "endOfRound" } }), []);
    });

    test("a condition tied to the current turn does not survive the round either", () => {
        assert.deepEqual(effectsOf({ slug: "quickened", value: 1, duration: { type: "currentTurn" } }), []);
    });

    test("durations that end on someone's turn are left for that turn to handle", () => {
        for (const type of ["endOfNextTurn", "startOfNextTurn", "sustained", "startOfTargetTurn"]) {
            assert.equal(effectsOf({ slug: "frightened", value: 1, duration: { type } }).length, 1, type);
        }
    });

    test("a manual condition stays until someone removes it", () => {
        assert.equal(effectsOf({ slug: "frightened", value: 1, duration: { type: "manual" } }).length, 1);
    });

    test("a condition with an unrecognised duration is dropped rather than left forever", () => {
        assert.deepEqual(effectsOf({ slug: "frightened", value: 1, duration: { type: "whenever" } }), []);
    });

    test("nothing ticks at all when automatic tracking is off", () => {
        const { combatants } = roundEnd([hero({ effects: [scared(3)] }), foe()], {
            settings: { autoDecrementConditions: false },
        });
        assert.equal(find(combatants, "h1").effects[0].value, 3);
    });
});

describe("persistent damage against resistance and weakness", () => {
    const burn = (overrides) => roundEnd([hero({ effects: [burning(5)], ...overrides }), foe()]).combatants;

    test("resistance to its type reduces it", () => {
        assert.equal(hpOf(burn({ resistances: [{ damageType: "fire", value: 2 }] }), "h1"), 37);
    });

    test("weakness to its type raises it", () => {
        assert.equal(hpOf(burn({ weaknesses: [{ damageType: "fire", value: 3 }] }), "h1"), 32);
    });

    test("weakness is added before resistance is taken off, clamping only at the end", () => {
        //3 damage against resistance 5 and weakness 4 is 2, not 0
        const char = hero({ effects: [burning(3)], resistances: [{ damageType: "fire", value: 5 }], weaknesses: [{ damageType: "fire", value: 4 }] });
        assert.equal(hpOf(roundEnd([char, foe()]).combatants, "h1"), 38);
    });

    test("an immune creature takes none of it", () => {
        assert.equal(hpOf(burn({ immunities: ["fire"] }), "h1"), 40);
    });

    test("temporary HP absorbs it before health does", () => {
        const char = hero({ effects: [burning(5)], stats: { currentHealth: 40, maxHealth: 40, tempHP: 3 } });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.equal(after.stats.tempHP, 0);
        assert.equal(after.stats.currentHealth, 38);
    });

    test("two damage types both land in the same round", () => {
        const bleeding = { slug: "persistent bleed", value: 2, damageType: "bleed", duration: { type: "flatCheck" } };
        const char = hero({ effects: [burning(5), bleeding] });
        assert.equal(hpOf(roundEnd([char, foe()]).combatants, "h1"), 33);
    });

    test("health floors at zero", () => {
        const char = hero({ effects: [burning(50)], stats: { currentHealth: 10, maxHealth: 40, tempHP: 0 } });
        assert.equal(hpOf(roundEnd([char, foe()]).combatants, "h1"), 0);
    });
});

describe("actions lost to slowed and stunned", () => {
    const withCondition = (effect) => find(roundEnd([hero({ effects: [effect] }), foe()]).combatants, "h1");
    const openActions = (char) => char.actionsRemaining.filter(Boolean).length;

    test("a creature with neither keeps all three", () => {
        assert.equal(openActions(find(roundEnd([hero(), foe()]).combatants, "h1")), 3);
    });

    test("slowed costs its value in actions and does not wear off", () => {
        const after = withCondition({ slug: "slowed", value: 1, duration: { type: "manual" } });
        assert.equal(openActions(after), 2);
        assert.equal(after.effects.find(e => e.slug === "slowed").value, 1);
    });

    test("stunned costs its value in actions and is spent doing so", () => {
        const after = withCondition({ slug: "stunned", value: 2, duration: { type: "manual" } });
        assert.equal(openActions(after), 1);
        assert.equal(after.effects.find(e => e.slug === "stunned"), undefined);
    });

    test("stunned larger than a turn is only partly paid off", () => {
        const after = withCondition({ slug: "stunned", value: 5, duration: { type: "manual" } });
        assert.equal(openActions(after), 0);
        assert.equal(after.effects.find(e => e.slug === "stunned").value, 2);
    });

    test("slowed and stunned do not stack: the higher value is what is lost", () => {
        const char = hero({ effects: [
            { slug: "slowed", value: 1, duration: { type: "manual" } },
            { slug: "stunned", value: 2, duration: { type: "manual" } },
        ] });
        assert.equal(openActions(find(roundEnd([char, foe()]).combatants, "h1")), 1);
    });

    test("slowed higher than stunned still only reduces stunned by what was lost", () => {
        const char = hero({ effects: [
            { slug: "slowed", value: 2, duration: { type: "manual" } },
            { slug: "stunned", value: 1, duration: { type: "manual" } },
        ] });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.equal(openActions(after), 1);
        assert.equal(after.effects.find(e => e.slug === "stunned"), undefined);
    });

    test("quickened hands out a fourth action", () => {
        assert.equal(openActions(withCondition({ slug: "quickened", value: 1, duration: { type: "manual" } })), 4);
    });

    test("quickened is granted before slowed takes one away", () => {
        const char = hero({ effects: [
            { slug: "quickened", value: 1, duration: { type: "manual" } },
            { slug: "slowed", value: 1, duration: { type: "manual" } },
        ] });
        assert.equal(openActions(find(roundEnd([char, foe()]).combatants, "h1")), 3);
    });

    test("a creature that loses quickened drops back to three", () => {
        const char = hero({ effects: [{ slug: "quickened", value: 1, duration: { type: "rounds", remaining: 1 } }] });
        assert.equal(openActions(find(roundEnd([char, foe()]).combatants, "h1")), 3);
    });
});

describe("off-guard follows the conditions that grant it", () => {
    const offGuard = { slug: "off-guard", value: 1, duration: { type: "manual" } };
    const slugsOf = (char) => char.effects.map(e => e.slug);

    test("it survives while a condition still grants it", () => {
        const char = hero({
            effects: [{ slug: "prone", value: 1, duration: { type: "manual" } }, offGuard],
            offGuardSources: ["prone"],
        });
        assert.ok(slugsOf(find(roundEnd([char, foe()]).combatants, "h1")).includes("off-guard"));
    });

    test("it clears once the last condition granting it has expired", () => {
        const char = hero({
            effects: [{ slug: "prone", value: 1, duration: { type: "endOfRound" } }, offGuard],
            offGuardSources: ["prone"],
        });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.deepEqual(slugsOf(after), []);
        assert.deepEqual(after.offGuardSources, []);
    });

    test("it stays while one of several sources is left", () => {
        const char = hero({
            effects: [
                { slug: "prone", value: 1, duration: { type: "endOfRound" } },
                { slug: "grabbed", value: 1, duration: { type: "manual" } },
                offGuard,
            ],
            offGuardSources: ["prone", "grabbed"],
        });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.ok(slugsOf(after).includes("off-guard"));
        assert.deepEqual(after.offGuardSources, ["grabbed"]);
    });

    test("a hand-toggled off-guard is left alone, having no condition behind it", () => {
        const char = hero({ effects: [offGuard], offGuardSources: ["manual"] });
        assert.ok(slugsOf(find(roundEnd([char, foe()]).combatants, "h1")).includes("off-guard"));
    });

    test("off-guard granted by the engine itself lasts as long as its source", () => {
        const context = { actorId: "f1", actorName: "Foe", actorSide: "foes", round: 1, actionName: "Trip" };
        const tripped = applyEffectsToChar(
            hero(), [{ type: "addCondition", condition: "prone", duration: { type: "manual" } }], context,
        );
        const flanked = manageOffGuard(hero(), "manual", "add");
        for (const char of [tripped, flanked]) {
            assert.ok(slugsOf(find(roundEnd([char, foe()]).combatants, "h1")).includes("off-guard"));
        }
    });

    test("syncOffGuard on its own is the same rule, for anything that removes effects", () => {
        const char = hero({ effects: [offGuard], offGuardSources: ["prone"] });
        assert.deepEqual(syncOffGuard(char).effects, []);
    });
});

describe("taking an obvious action", () => {
    const hidden = (instanceId = "hid-1") => ({
        slug: "hidden", value: 1, endsOnObviousAction: true,
        duration: { type: "manual" }, source: { instanceId },
    });

    test("drops the hidden the actor was holding", () => {
        const { combatants } = takeObviousAction({ combatants: [hero({ effects: [hidden()] })], actorId: "h1", instanceIds: ["hid-1"] });
        assert.deepEqual(find(combatants, "h1").effects, []);
    });

    test("leaves conditions that carry no such promise", () => {
        const char = hero({ effects: [hidden(), scared(2)] });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: ["hid-1"] });
        assert.deepEqual(find(combatants, "h1").effects.map(e => e.slug), ["frightened"]);
    });

    test("spares a hidden the same action just applied", () => {
        //The ids are the ones held before the action, so one applied by it is not also ended by it
        const char = hero({ effects: [hidden("hid-new")] });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: ["hid-old"] });
        assert.equal(find(combatants, "h1").effects.length, 1);
    });

    test("an actor holding none of them is left alone", () => {
        const char = hero({ effects: [scared(2)] });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: [] });
        assert.equal(find(combatants, "h1").effects.length, 1);
    });

    test("takes the off-guard the dropped condition was feeding with it", () => {
        const char = hero({
            effects: [hidden(), { slug: "off-guard", value: 1, duration: { type: "manual" } }],
            offGuardSources: ["hidden"],
        });
        const { combatants } = takeObviousAction({ combatants: [char], actorId: "h1", instanceIds: ["hid-1"] });
        assert.deepEqual(find(combatants, "h1").effects, []);
    });
});

describe("starting a turn", () => {
    const applied = (type, actorId, appliedRound = 1) => ({
        slug: "frightened", value: 1,
        duration: { type, actorId, actorName: "Valeros", appliedRound },
    });

    test("the previous actor's attack penalty and spent riders clear", () => {
        const previous = hero({ mapAttacks: 2, spentRiders: ["trait:flourish"] });
        const { combatants } = startTurn({ combatants: [previous, foe()], round: 1, actorId: "f1", previousActorId: "h1" });
        assert.equal(find(combatants, "h1").mapAttacks, 0);
        assert.deepEqual(find(combatants, "h1").spentRiders, []);
    });

    test("a condition timed to the applier's next turn is reported when that turn arrives", () => {
        const target = foe({ effects: [applied("endOfNextTurn", "h1", 1)] });
        const { expiring } = startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" });
        assert.equal(expiring.length, 1);
        assert.equal(expiring[0].charId, "f1");
    });

    test("it is not reported in the round it was applied in", () => {
        const target = foe({ effects: [applied("endOfNextTurn", "h1", 2)] });
        assert.deepEqual(startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" }).expiring, []);
    });

    test("a sustained condition is reported as sustainable rather than as gone", () => {
        const target = foe({ effects: [applied("sustained", "h1", 1)] });
        const { expiring } = startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" });
        assert.equal(expiring[0].sustained, true);
    });

    test("one timed to the start of the applier's turn is already over when it is reported", () => {
        const target = foe({ effects: [applied("startOfNextTurn", "h1", 1)] });
        const { expiring } = startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" });
        assert.equal(expiring[0].expiresNow, true);
    });

    test("one timed to the afflicted creature's own turn waits for that creature", () => {
        const target = foe({ effects: [{ slug: "frightened", value: 1, duration: { type: "startOfTargetTurn", appliedRound: 1 } }] });
        assert.deepEqual(startTurn({ combatants: [hero(), target], round: 2, actorId: "h1" }).expiring, []);
        assert.equal(startTurn({ combatants: [hero(), target], round: 2, actorId: "f1" }).expiring.length, 1);
    });

    test("nothing is reported when automatic tracking is off", () => {
        const target = foe({ effects: [applied("endOfNextTurn", "h1", 1)] });
        const { expiring } = startTurn({
            combatants: [hero(), target], round: 2, actorId: "h1",
            settings: { autoDecrementConditions: false },
        });
        assert.deepEqual(expiring, []);
    });
});

test("spendActions takes them off the end, the way the card does", () => {
    const { combatants } = spendActions({ combatants: [hero()], actorId: "h1", cost: 2 });
    assert.deepEqual(find(combatants, "h1").actionsRemaining, [true, false, false]);
});

test("spendActions cannot go below nothing left", () => {
    const { combatants } = spendActions({ combatants: [hero({ actionsRemaining: [false, false, true] })], actorId: "h1", cost: 3 });
    assert.deepEqual(find(combatants, "h1").actionsRemaining, [false, false, false]);
});
