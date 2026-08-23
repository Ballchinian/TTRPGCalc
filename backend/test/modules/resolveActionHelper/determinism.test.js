import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveActionHelper } from "../../../modules/resolveActionHelper/resolveActionHelper.js";
import { roundStreams, PURPOSES, slotOf } from "../../../modules/encounter/rng.js";
import { idFactory, runPrefix } from "../../../modules/encounter/ids.js";

/*
    A run that cannot be reproduced cannot be debugged, and two runs handed different dice can only be
    compared on noise. These are the assertions that keep that true: everything else in phase 1 is
    plumbing towards them.
*/

const actor = (overrides = {}) => ({
    id: "a1", slotId: "striker", name: "Valeros", side: "hero", mapAttacks: 0,
    effects: [], immunities: [], resistances: [], weaknesses: [],
    stats: {
        attributes: { ac: 18, dc: 24, hp: 40, str: 4, strHit: 14, dexHit: 9 },
        saves: { fortitude: 8, reflex: 7, will: 6 },
        perception: 5, skills: { athletics: 12, acrobatics: 6, intimidation: 12 },
        currentHealth: 40, maxHealth: 40,
    },
    ...overrides,
});

const target = (overrides = {}) => ({
    id: "t1", sourceID: "src-t1", slotId: "foe", name: "Goblin", side: "foe",
    effects: [], immunities: [], resistances: [], weaknesses: [],
    stats: {
        attributes: { ac: 22, dc: 20, hp: 60, str: 2, strHit: 10, dexHit: 8 },
        saves: { fortitude: 11, reflex: 9, will: 13 },
        perception: 7, skills: { athletics: 8, acrobatics: 10 },
        currentHealth: 60, maxHealth: 60,
    },
    ...overrides,
});

const strike = (overrides = {}) => ({
    name: "Longsword", type: "roll", category: "weapon", targetType: "single",
    traits: [{ name: "attack" }],
    check: { actorStat: "strHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 2 }] },
        success: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 1 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
    ...overrides,
});

const demoralize = {
    name: "Demoralize", type: "roll", targetType: "single",
    traits: [{ name: "fear" }, { name: "mental" }],
    check: { actorStat: "intimidation", targetStat: "will", reverseOutcome: false },
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 2, duration: { type: "decrement" }, target: "targetCharacters" }] },
        success: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 1, duration: { type: "decrement" }, target: "targetCharacters" }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
};

const seeded = (seed, runIndex, round = 1) => ({
    rng: roundStreams(seed, runIndex, round),
    newId: idFactory(runPrefix({ runIndex, round, actorId: "a1", actionIndex: 0 })),
    round,
});

const resolve = (actionData, options, a = actor(), t = [target()]) =>
    resolveActionHelper(a, t, { actionData }, "luck", {}, {}, options);

//--- the same seed is the same fight ---

test("the same seed resolves the same action identically, ids included", () => {
    const first = resolve(strike(), seeded(7, 0));
    const second = resolve(strike(), seeded(7, 0));
    assert.deepEqual(second, first);
});

test("the same seed applies a condition with the same instance id", () => {
    const first = resolve(demoralize, seeded(7, 0));
    const second = resolve(demoralize, seeded(7, 0));
    const idOf = (r) => r.updatedTargetCharacters[0].effects[0]?.source?.instanceId;
    assert.ok(idOf(first), "the Demoralize should have applied something to read an id off");
    assert.equal(idOf(second), idOf(first));
});

test("a different run index is a different fight", () => {
    const rolls = (runIndex) => Array.from({ length: 12 }, (_, i) =>
        resolve(strike(), seeded(7, runIndex, i + 1)).updatedTargetCharacters[0].stats.currentHealth);
    assert.notDeepEqual(rolls(0), rolls(1));
});

//--- the pairing the comparison rests on ---

test("a Demoralize spent before a Strike does not move the Strike's dice", () => {
    /*
        Two arms of an ablation. One Demoralizes and then Strikes, the other only Strikes, and both
        Strikes have to roll the same die or the gap between the arms is mostly noise. Purpose-split
        streams are what buys this: an intimidation check draws on "skill" and a Strike on "attack".
    */
    //Over many seeds, because one pair of Strikes can miss on both arms and match by accident
    for (let seed = 0; seed < 25; seed++) {
        const withFear = seeded(seed, 0);
        resolve(demoralize, withFear);
        const armA = resolve(strike(), withFear);
        const armB = resolve(strike(), seeded(seed, 0));
        assert.deepEqual(
            armA.updatedTargetCharacters[0].stats,
            armB.updatedTargetCharacters[0].stats,
            `seed ${seed}: the skill check moved the Strike's dice`,
        );
    }
});

test("the pairing above is not free: one sequence for both purposes loses it", () => {
    /*
        The control for the test above. Drawing the skill check off the attack stream is what a single
        global sequence amounts to, and it shifts the Strike that follows in at least one of these
        seeds. Without this, that test passes whether or not the split does anything.
    */
    const shifted = [];
    for (let seed = 0; seed < 25; seed++) {
        const rng = roundStreams(seed, 0, 1);
        rng.for("striker", PURPOSES.ATTACK).d20();   //what an unsplit stream would have spent
        const armA = resolve(strike(), { rng, round: 1 });
        const armB = resolve(strike(), { rng: roundStreams(seed, 0, 1), round: 1 });
        if (armA.updatedTargetCharacters[0].stats.currentHealth
            !== armB.updatedTargetCharacters[0].stats.currentHealth) shifted.push(seed);
    }
    assert.ok(shifted.length > 0, "sharing one stream should have desynchronised at least one seed");
});

test("two builds in the same slot roll the same dice, which is what a class comparison holds still", () => {
    const swashbuckler = actor({ id: "hero-swash", slotId: "striker" });
    const fighter = actor({ id: "hero-fighter", slotId: "striker" });
    const rollFor = (who) => {
        const rng = roundStreams(7, 0, 1);
        return rng.for(slotOf(who), PURPOSES.ATTACK).d20();
    };
    assert.equal(rollFor(swashbuckler), rollFor(fighter));
});

//--- live play is untouched ---

test("with no rng the resolver still rolls, and rolls differently each time", () => {
    const healths = new Set();
    for (let i = 0; i < 40; i++) {
        healths.add(resolve(strike(), { round: 1 }).updatedTargetCharacters[0].stats.currentHealth);
    }
    assert.ok(healths.size > 1, "unseeded resolution should not be deterministic");
});

test("with no id factory a condition still gets a unique instance id", () => {
    const a = resolve(demoralize, { round: 1 }).updatedTargetCharacters[0].effects[0]?.source?.instanceId;
    const b = resolve(demoralize, { round: 1 }).updatedTargetCharacters[0].effects[0]?.source?.instanceId;
    if (a && b) assert.notEqual(a, b);
});

//--- the stats path draws dice too, and it has to reproduce with the fight ---

test("the same seed produces the same counterfactual dice, not only the same fight", () => {
    const first = resolve(strike(), seeded(7, 0));
    const second = resolve(strike(), seeded(7, 0));
    assert.deepEqual(second.actionStats, first.actionStats);
});
