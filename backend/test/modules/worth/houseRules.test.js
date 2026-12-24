import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { DND_RULES, PATHFINDER_RULES } from "../../../data/houseRules.ts";
import { makeCatalog } from "../../../modules/encounter/catalog.ts";
import { compareWorth } from "../../../modules/worth/worth.ts";
import { dnd } from "../../../modules/worth/dnd/dnd.ts";
import { pathfinder } from "../../../modules/worth/pathfinder/pathfinder.ts";
import { fighter, longsword, ogre } from "../encounter/branches/fixtures.js";

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.001, `${actual} is not ${expected}`);
const swing = { type: "weapon", name: "Sword", targetIds: ["foe"] };

const EVERY_CHANGE = { criticalDamage: "dice", flanking: "advantage", naturalTwenty: "critical", beatByTen: false };

describe("Pathfinder", () => {
    const blast = (amount) => ({ effects: [{ type: "damage", damageType: "fire", number: { numRolled: 0, diceRolled: 1, modifier: amount } }] });
    const burst = {
        name: "Burst", category: "spell", rank: 1, type: "roll", targetType: "aoe", actionCost: 2, traits: [],
        check: { actorStat: "dc", targetStat: "reflex" },
        outcomes: { criticalSuccess: blast(10), success: blast(10), failure: blast(10), criticalFailure: blast(10) },
    };

    //+12 for 1d8 + 4 on AC 18: hits for 8.5 on 6 to 15, and criticals for 17 on 16 or more
    const worthOf = (houseRules, { ac = 18, traits = [], hero = {}, foesOffGuard = false, action = swing } = {}) => {
        const foe = { ...ogre(), id: "foe" };
        const sword = { ...longsword(), name: "Sword", traits: [{ name: "attack" }, ...traits] };
        const catalog = makeCatalog({ weapons: [sword], spells: [burst] });
        return compareWorth({
            rules: pathfinder({ catalog, foesOffGuard, houseRules: { ...PATHFINDER_RULES, ...houseRules } }),
            combatants: [{ ...fighter(), ...hero }, { ...foe, stats: { ...foe.stats, attributes: { ...foe.stats.attributes, ac } } }],
            order: ["fighter", "foe"], heroId: "fighter", options: [action, action],
        }).options[0].direct;
    };

    test("doubling only the dice leaves the modifier as it is", () => {
        //10 x 8.5 + 5 x (9 + 4)
        near(worthOf({ criticalDamage: "dice" }), 7.5);
    });

    test("a deadly weapon's extra die is still added once", () => {
        //10 x 8.5 + 5 x (9 + 4 + 5.5)
        near(worthOf({ criticalDamage: "dice" }, { traits: [{ name: "deadly", data: { die: "d10" } }] }), 8.875);
    });

    test("without beat by 10, only a natural 20 is critical", () => {
        //14 x 8.5 + 17
        near(worthOf({ beatByTen: false }), 6.8);
    });

    test("a natural 20 that would miss is a hit, or a critical hit by house rule", () => {
        near(worthOf({}, { ac: 33 }), 0.425);
        near(worthOf({ naturalTwenty: "critical" }, { ac: 33 }), 0.85);
    });

    test("a natural 1 stays one step worse when natural 20 changes", () => {
        //On AC 3 every total beats it by 10, so a 1 is a plain hit
        near(worthOf({ naturalTwenty: "critical" }, { ac: 3 }), 16.575);
    });

    test("off-guard gives advantage in place of lower armour", () => {
        near(worthOf({}, { foesOffGuard: true }), 10.2);
        //200 x 8.5 + 175 x 17, out of 400
        near(worthOf({ flanking: "advantage" }, { foesOffGuard: true }), 11.6875);
        near(worthOf({ flanking: "advantage" }), 8.5);
    });

    test("Sneak Attack still counts when off-guard gives advantage", () => {
        const rogue = { classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } };
        //200 x 12 + 175 x 24, out of 400
        near(worthOf({ flanking: "advantage" }, { foesOffGuard: true, traits: [{ name: "finesse" }], hero: rogue }), 16.5);
    });

    test("saves are the same under every house rule", () => {
        const spell = { action: { type: "spell", name: "Burst", targetIds: ["foe"] }, foesOffGuard: true };
        near(worthOf(EVERY_CHANGE, spell), worthOf({}, spell));
    });
});

describe("D&D", () => {
    const weapon = (name, reach) => ({ name, reach, toHit: 7, dice: [{ count: 2, sides: 6 }], modifier: 3 });
    const creature = (id, side, ac = 17) => ({
        id, name: id, side, ac, saves: { str: 2, dex: 6, con: 4, int: 0, wis: 0, cha: 0 }, humanoid: true, attacksPerTurn: 1,
        weapons: [weapon("Sword", "melee"), weapon("Bow", "ranged")], spells: [], casting: { dc: 15, toHit: 7 },
        effects: [], stats: { currentHealth: 500 },
    });
    const compared = (houseRules, { ac, action = swing, usual = {} } = {}) => compareWorth({
        rules: dnd({ ...DND_RULES, ...houseRules }), combatants: [creature("hero", "hero"), creature("foe", "foe", ac)],
        order: ["hero", "foe"], heroId: "hero", options: [action, action], usual,
    }).options[0];
    const worthOf = (houseRules, setting) => compared(houseRules, setting).direct;
    const hold = { type: "spell", name: "Hold Person", castRank: 2, targetIds: ["foe"] };

    //+7 for 2d6 + 3 on AC 17: hits for 10 on 10 to 19, and a critical for 17 on 20
    test("doubling all the damage doubles the modifier too", () => {
        //10 x 10 + 20
        near(worthOf({ criticalDamage: "total" }), 6);
    });

    test("beating armour by 10 is critical by house rule", () => {
        //AC 15: 8 to 17 hit, 18 to 20 are critical
        near(worthOf({ beatByTen: true }, { ac: 15 }), 7.55);
    });

    test("a natural 20 that would miss is only a hit when it is one step better", () => {
        near(worthOf({ naturalTwenty: "step" }, { ac: 40 }), 0.5);
        near(worthOf({ naturalTwenty: "step" }), 5.85);
    });

    test("a natural 1 always misses, even when beating armour by 10 is critical", () => {
        //AC -5: 2 to 20 are critical
        near(worthOf({ beatByTen: true }, { ac: -5 }), 16.15);
    });

    test("flanking helps the party's attacks from up close, and only those", () => {
        const bow = { ...swing, name: "Bow" };
        near(worthOf({}), 5.85);
        //AC 15: 12 x 10 + 17
        near(worthOf({ flanking: "armour" }), 6.85);
        //280 x 10 + 39 x 17, out of 400
        near(worthOf({ flanking: "advantage" }), 8.6575);
        near(worthOf({ flanking: "armour" }, { action: bow }), 5.85);
        near(worthOf({ flanking: "advantage" }, { action: bow }), 5.85);
    });

    test("flanking does not help enemies", () => {
        const setting = { action: hold, usual: { foe: { type: "weapon", name: "Sword", times: 1, targetId: "hero" } } };
        assert.ok(compared({}, setting).prevented > 0);
        near(compared({ flanking: "advantage" }, setting).prevented, compared({}, setting).prevented);
    });

    test("saves are the same under every house rule", () => {
        const spell = { action: { type: "spell", name: "Fireball", castRank: 3, targetIds: ["foe"] } };
        near(worthOf({ criticalDamage: "total", flanking: "advantage", naturalTwenty: "step", beatByTen: true }, spell), worthOf({}, spell));
    });
});
