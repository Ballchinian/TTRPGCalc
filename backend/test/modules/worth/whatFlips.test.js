import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { whatFlips } from "../../../modules/worth/flips.ts";
import { makeCatalog } from "../../../modules/encounter/catalog.ts";
import { pathfinderFight } from "./pathfinderFight.js";
import { mage, fighter, ogre, longsword, fear } from "../encounter/branches/fixtures.js";

//Against Reflex +6 and DC 19 a basic save deals 0.925 of its full amount on average
//Fear adds 1.785 when the fighter Strikes once a turn. A second Strike gains 0.425, 1.275 and 2.125 at frightened 1, 2 and 3,
//so at twice a turn it adds 0.45 x 1.275 + 0.45 x 4.25 + 0.05 x 8.925 = 2.9325

const fire = (amount) => ({ effects: [{ type: "damage", damageType: "fire", number: { numRolled: 0, diceRolled: 1, modifier: amount } }] });
const spell = (name, amount, targetType) => ({
    name, category: "spell", rank: 1, type: "roll", targetType, actionCost: 2, traits: [],
    check: { actorStat: "dc", targetStat: "reflex" },
    outcomes: { criticalSuccess: fire(amount), success: fire(amount), failure: fire(amount), criticalFailure: fire(amount) },
});

const catalog = makeCatalog({
    weapons: [longsword()],
    spells: [
        { ...fear(), actionCost: 2 },
        ...[2, 6, 10, 20].map(amount => spell(`Burst ${amount}`, amount, "aoe")),
        ...[2, 5, 14, 20].map(amount => spell(`Dart ${amount}`, amount, "single")),
    ],
});

const cast = (name, targetIds = ["ogre"]) => ({ type: "spell", name, targetIds });
const fighterStrikes = (times) => ({ usual: { fighter: { type: "weapon", name: "Longsword", times, targetId: "ogre" } } });

const another = (number) => ({ ...ogre(), id: `ogre${number}`, name: `Ogre ${number}` });
const withReflex = (char, reflex) => ({ ...char, stats: { ...char.stats, saves: { ...char.stats.saves, reflex } } });

const flips = (first, second, { foes = [ogre()], usual = {} } = {}) => whatFlips(pathfinderFight({
    combatants: [mage(), fighter(), ...foes], order: ["mage", "fighter", ...foes.map(f => f.id)], heroId: "mage",
    catalog, usual, options: [first, second],
}));

describe("how many enemies an area hits", () => {
    const three = { foes: [ogre(), another(2), another(3)] };
    const all = ["ogre", "ogre2", "ogre3"];

    test("a winning area loses once it hits too few", () => {
        //5.55 an enemy against 12.95
        assert.deepEqual(flips(cast("Burst 6", all), cast("Dart 14"), three).flip, { by: "enemies", has: 3, needed: 2 });
    });

    test("a losing area wins once it hits enough", () => {
        //5.55 an enemy against 18.5
        assert.deepEqual(flips(cast("Dart 20"), cast("Burst 6", ["ogre", "ogre2"]), three).flip, { by: "enemies", has: 2, needed: 4 });
    });

    test("drawing level is not winning", () => {
        //Two enemies at 9.25 match 18.5 exactly
        assert.deepEqual(flips(cast("Burst 10"), cast("Dart 20")).flip, { by: "enemies", has: 1, needed: 3 });
    });

    test("more enemies than a fight would hold are never suggested", () => {
        //1.85 an enemy needs eleven to pass 18.5
        assert.equal(flips(cast("Burst 2"), cast("Dart 20")).flip, null);
    });

    test("an area that wins on any one enemy holds", () => {
        assert.deepEqual(flips(cast("Burst 20", all), cast("Dart 5"), three), { flip: null, holds: ["enemies"] });
    });

    test("nothing is claimed when it depends on which enemy is hit", () => {
        //5.55 on the ogre beats 4.625, and 1.5 on the nimble one does not
        const foes = [ogre(), withReflex(another(2), 19)];
        assert.deepEqual(flips(cast("Burst 6", ["ogre", "ogre2"]), cast("Dart 5"), { foes }), { flip: null, holds: [] });
    });

    test("two areas would hit the same enemies, so their number is left alone", () => {
        assert.deepEqual(flips(cast("Burst 20", all), cast("Burst 2"), three), { flip: null, holds: [] });
    });
});

describe("how often the party attacks", () => {
    //Dart 2 averages 1.85, between Fear at one Strike a turn and Fear at two
    test("a debuff wins once the party attacks enough", () => {
        assert.deepEqual(flips(cast("Fear"), cast("Dart 2"), fighterStrikes(1)).flip, { by: "attacks", who: ["fighter"], times: 2 });
    });

    test("a debuff loses once the party attacks too little", () => {
        assert.deepEqual(flips(cast("Fear"), cast("Dart 2"), fighterStrikes(2)).flip, { by: "attacks", who: ["fighter"], times: 1 });
    });

    test("damage far ahead of a debuff holds", () => {
        assert.deepEqual(flips(cast("Fear"), cast("Dart 20"), fighterStrikes(1)), { flip: null, holds: ["attacks"] });
    });

    test("nothing is said of attacks that make no difference to either option", () => {
        assert.deepEqual(flips(cast("Dart 20"), cast("Dart 5"), fighterStrikes(1)), { flip: null, holds: [] });
    });

    test("nothing is said of attacks when nobody makes any", () => {
        assert.deepEqual(flips(cast("Fear"), cast("Dart 20")), { flip: null, holds: [] });
    });
});

test("level options have no answer to flip", () => {
    assert.equal(flips(cast("Dart 20"), cast("Dart 20")), null);
});
