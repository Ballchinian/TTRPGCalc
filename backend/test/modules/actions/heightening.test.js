import { test } from "node:test";
import assert from "node:assert/strict";
import { withHeightening, heighteningSteps, resolveCastRank, cantripRank, baseRank } from "../../../modules/actions/heightening.js";

/*
    Comparing a spell at two ranks is one of the questions this app exists to answer, so the step
    count and where the extra dice land are both load-bearing. Getting the step count wrong scales
    every number in the comparison; landing the dice on the wrong effect moves damage between the
    spell and whatever rider happens to be attached to it.
*/

const spell = (overrides = {}) => ({
    name: "Test Spell",
    category: "spell",
    rank: 1,
    heightening: { interval: 1, dice: { numRolled: 2, diceRolled: 6 }, flat: 0 },
    outcomes: {
        criticalFailure: { effects: [{ type: "damage", damageType: "fire", number: { numRolled: 4, diceRolled: 6, modifier: 0 }, multiplier: 2 }] },
        failure: { effects: [{ type: "damage", damageType: "fire", number: { numRolled: 4, diceRolled: 6, modifier: 0 }, multiplier: 1 }] },
        success: { effects: [{ type: "damage", damageType: "fire", number: { numRolled: 4, diceRolled: 6, modifier: 0 }, multiplier: 0.5 }] },
        criticalSuccess: { effects: [] },
    },
    ...overrides,
});

const firstDamage = (mod, key = "failure") => mod.outcomes[key].effects.find(e => e.type === "damage");

//--- Which rank a cast happens at ---

test("resolveCastRank: a spell is cast at the rank it is written at unless a higher one is asked for", () => {
    assert.equal(resolveCastRank(spell({ rank: 3 }), undefined, 10), 3);
    assert.equal(resolveCastRank(spell({ rank: 3 }), 6, 10), 6);
});

test("resolveCastRank: a spell cannot be cast below its own rank, nor above 10th", () => {
    assert.equal(resolveCastRank(spell({ rank: 5 }), 2, 20), 5);
    assert.equal(resolveCastRank(spell({ rank: 5 }), 40, 20), 10);
});

test("resolveCastRank: a cantrip ignores the request and follows the caster's level", () => {
    //Half the caster's level rounded up, which is the whole of PF2e's cantrip scaling
    assert.equal(resolveCastRank(spell({ rank: 0 }), 9, 7), 4);
    assert.equal(resolveCastRank(spell({ rank: 0 }), 1, 20), 10);
    assert.equal(cantripRank(1), 1);
    assert.equal(cantripRank(-1), 1, "a level -1 creature still casts at 1st");
});

test("baseRank: a cantrip is written at 1st, which is what it heightens from", () => {
    assert.equal(baseRank({ rank: 0 }), 1);
    assert.equal(baseRank({ rank: 4 }), 4);
    assert.equal(baseRank({}), 1);
});

//--- How many steps that is worth ---

test("heighteningSteps: counts one step per rank for a Heightened (+1) spell", () => {
    assert.equal(heighteningSteps(spell({ rank: 1 }), 1), 0);
    assert.equal(heighteningSteps(spell({ rank: 1 }), 4), 3);
});

test("heighteningSteps: a Heightened (+2) spell only steps every other rank", () => {
    const s = spell({ heightening: { interval: 2, dice: { numRolled: 2, diceRolled: 6 } } });
    assert.equal(heighteningSteps(s, 2), 0, "one rank up is not yet a step");
    assert.equal(heighteningSteps(s, 3), 1);
    assert.equal(heighteningSteps(s, 4), 1);
    assert.equal(heighteningSteps(s, 5), 2);
});

test("heighteningSteps: never goes negative when a spell is somehow read below its rank", () => {
    assert.equal(heighteningSteps(spell({ rank: 5 }), 2), 0);
});

//--- Where the extra dice land ---

test("withHeightening: extra dice of the spell's own size grow its damage in every outcome", () => {
    const out = withHeightening(spell(), 2);
    assert.equal(firstDamage(out, "failure").number.numRolled, 8, "4d6 plus two steps of 2d6");
    assert.equal(firstDamage(out, "criticalFailure").number.numRolled, 8);
    assert.equal(firstDamage(out, "success").number.numRolled, 8);
    //Multipliers are the spell's own and must survive untouched
    assert.equal(firstDamage(out, "success").multiplier, 0.5);
});

test("withHeightening: a different die size takes the bonus die slot rather than being rounded off", () => {
    const s = spell({ heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 8 } } });
    const out = withHeightening(s, 3);
    const dmg = firstDamage(out);
    assert.equal(dmg.number.numRolled, 4, "the spell's own dice are unchanged");
    assert.deepEqual(dmg.number.bonusDice, { numRolled: 3, diceRolled: 8 });
});

test("withHeightening: a third die size rides along as its own effect instead of vanishing", () => {
    const s = spell({
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 10 } },
        outcomes: { failure: { effects: [{ type: "damage", damageType: "fire", number: { numRolled: 4, diceRolled: 6, modifier: 0, bonusDice: { numRolled: 1, diceRolled: 8 } } }] } },
    });
    const effects = withHeightening(s, 2).outcomes.failure.effects;
    assert.equal(effects.length, 2);
    assert.deepEqual(effects[1].number, { numRolled: 2, diceRolled: 10, modifier: 0 });
    assert.equal(effects[1].damageType, "fire", "the extra dice are the same damage type as the spell");
});

test("withHeightening: flat heightening lands on the modifier", () => {
    const s = spell({ heightening: { interval: 1, flat: 3 } });
    assert.equal(firstDamage(withHeightening(s, 2)).number.modifier, 6);
});

test("withHeightening: a healing spell grows when it deals no damage", () => {
    const s = spell({
        outcomes: { success: { effects: [{ type: "healing", number: { numRolled: 1, diceRolled: 8, modifier: 8 } }] } },
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 8 }, flat: 8 },
    });
    const heal = withHeightening(s, 2).outcomes.success.effects[0];
    assert.equal(heal.number.numRolled, 3);
    assert.equal(heal.number.modifier, 24);
});

test("withHeightening: a class rider attached to the spell is left out of the growth", () => {
    const s = spell({
        outcomes: { failure: { effects: [
            { type: "damage", _classRider: true, damageType: "precision", number: { numRolled: 1, diceRolled: 6, modifier: 0 } },
            { type: "damage", damageType: "fire", number: { numRolled: 4, diceRolled: 6, modifier: 0 } },
        ] } },
    });
    const effects = withHeightening(s, 1).outcomes.failure.effects;
    assert.equal(effects[0].number.numRolled, 1, "the rider is somebody else's dice");
    assert.equal(effects[1].number.numRolled, 6);
});

//--- When nothing should happen ---

test("withHeightening: casting at the written rank changes nothing", () => {
    const s = spell();
    assert.equal(withHeightening(s, 0), s);
});

test("withHeightening: a spell with no heightening entry is returned untouched", () => {
    const s = spell({ heightening: null });
    assert.equal(withHeightening(s, 4), s);
});

test("withHeightening: a weapon is never heightened, whatever it is handed", () => {
    const w = spell({ category: "weapon" });
    assert.equal(withHeightening(w, 3), w);
});
