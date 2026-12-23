import { test } from "node:test";
import assert from "node:assert/strict";
import { logFormatter } from "../../../modules/resolveActionHelper/logFormatter.ts";

/*
    What the combat log says out loud. Averaged estimates are the interesting half: the number that
    reaches a hit point is whole, but the estimate beside it is not, and a log that rounds the two
    together cannot tell a 6.0 from a 6.9.

    Fixtures use 1d8+4 (average 8.5) and 2d6+3 (average 10), so the arithmetic reads by hand.
*/

const D8_PLUS_4 = { numRolled: 1, diceRolled: 8, modifier: 4 };
const TWO_D6_PLUS_3 = { numRolled: 2, diceRolled: 6, modifier: 3 };

const automatic = (effects) => [{ actionType: "automatic", activeActorName: "Lytel", name: "Longsword", effects }];
const bodyOf = (effects, diceMode = "avg") => logFormatter(automatic(effects), diceMode).lines[0].body;

test("an averaged estimate keeps its half, so a 6.9 no longer reads as a 6", () => {
    assert.equal(bodyOf([{ type: "damage", number: D8_PLUS_4 }]), "~8.5 dmg");
});

test("a whole average drops the trailing zero, and now means exactly that", () => {
    assert.equal(bodyOf([{ type: "damage", number: TWO_D6_PLUS_3 }]), "~10 dmg");
});

test("the resistance-adjusted figure wins over the raw dice when the resolver left one", () => {
    //_rawDamage is the whole number HP lost; _rawDamageExact is the estimate the log reports
    const effects = [{ type: "damage", damageType: "fire", number: D8_PLUS_4, _rawDamage: 3, _rawDamageExact: 3.5 }];
    assert.equal(bodyOf(effects), "~3.5 (fire) dmg");
});

test("healing reads the same way", () => {
    assert.equal(bodyOf([{ type: "healing", number: D8_PLUS_4 }]), "~8.5 heal");
});

const partsOf = (effects, diceMode = "avg") => logFormatter(automatic(effects), diceMode).lines[0].bodyParts;

test("the estimate carries the dice it came from, so the log can say where ~8.5 started", () => {
    const [part] = partsOf([{ type: "damage", number: D8_PLUS_4 }]);
    assert.equal(part.tooltip, "1d8+4 avg 8.5");
});

test("and names the whole number that reached the target when the two differ", () => {
    const [part] = partsOf([{ type: "damage", number: D8_PLUS_4, _rawDamage: 8, _rawDamageExact: 8.5 }]);
    assert.equal(part.tooltip, "1d8+4 avg 8.5, 8 applied");
});

test("avg mode's multiplier is labelled, since it weights outcomes rather than doubling damage", () => {
    const [part] = partsOf([{ type: "damage", number: TWO_D6_PLUS_3, avgMultiplier: 1.15 }]);
    assert.equal(part.tooltip, "2d6+3 avg 10 *1.15 across outcomes = 11.5");
});

test("a rolled result is left alone: luck mode has a total, not an estimate", () => {
    const effects = [{ type: "damage", number: D8_PLUS_4, _diceRolls: [6], _diceModifier: 4, _diceMultiplier: 1 }];
    assert.equal(bodyOf(effects, "luck"), "1d8+4 dmg");
});
