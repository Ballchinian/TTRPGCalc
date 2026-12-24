import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { dnd } from "../../../../modules/worth/dnd/dnd.ts";
import { compareWorth } from "../../../../modules/worth/worth.ts";
import { whatFlips } from "../../../../modules/worth/flips.ts";

//Sword or Bow (+7, 2d6+3) on AC 17 hits on 10 or more, for 10 or a critical 17:
//normal (10 x 10 + 17) / 20 = 5.85
//advantage (280 x 10 + 39 x 17) / 400 = 8.6575, or 319 x 17 / 400 = 13.5575 when every hit is critical
//disadvantage (120 x 10 + 17) / 400 = 3.0425
const SWING = 5.85;
const EDGE = 2.8075; //gained by advantage, and equally lost by disadvantage
const HELD_EDGE = 7.7075;

const near = (actual, expected, label = "value") =>
    assert.ok(Math.abs(actual - expected) < 0.001, `${label}: ${actual} is not ${expected}`);

const weapon = (name, reach) => ({ name, reach, toHit: 7, dice: [{ count: 2, sides: 6 }], modifier: 3 });

//Against DC 15 the chance to fail is Strength 0.6, Dexterity 0.4, Constitution 0.5, Wisdom 0.7
const creature = (id, side, changes = {}) => ({
    id, name: id, side, ac: 17, saves: { str: 2, dex: 6, con: 4, int: 10, wis: 0, cha: 10 }, humanoid: true, attacksPerTurn: 1,
    weapons: [weapon("Sword", "melee"), weapon("Bow", "ranged")],
    spells: ["Fireball", "Shatter", "Fire Bolt", "Sacred Flame", "Hold Person", "Blindness/Deafness", "Guiding Bolt", "Bless"],
    casting: { dc: 15, toHit: 7 }, shoveDC: 15, effects: [], stats: { currentHealth: 500 }, ...changes,
});

const cast = (name, castRank = 0, targetIds = ["foe"]) => ({ type: "spell", name, castRank, targetIds });
const sword = { type: "weapon", name: "Sword", targetIds: ["foe"] };
const shove = { type: "global_action", name: "Shove", targetIds: ["foe"] };
const swings = (times, targetId = "foe") => ({ type: "weapon", name: "Sword", times, targetId });
const shots = { ...swings(1), name: "Bow" };
const casts = (name, castRank = 0, targetId = "foe") => ({ type: "spell", name, times: 1, targetId, castRank });

const fight = (options, { hero, ally, foe, others = [], order = ["hero", "ally", "foe"], usual = {} } = {}) => ({
    rules: dnd(), options, order, usual, heroId: "hero",
    combatants: [creature("hero", "hero", hero), creature("ally", "hero", ally), creature("foe", "foe", foe), ...others],
});
const worthOf = (option, setting) => compareWorth(fight([option, sword], setting)).options[0];
const withSaves = (changes) => ({ saves: { ...creature("foe", "foe").saves, ...changes } });

const degreesAre = (option, expected) => {
    assert.deepEqual(option.degrees.map(d => d.degree).sort(), Object.keys(expected).sort());
    for (const { degree, chance, worth } of option.degrees) {
        near(chance, expected[degree][0], `${degree} chance`);
        near(worth, expected[degree][1], `${degree} worth`);
    }
};

describe("attack rolls", () => {
    test("meeting AC hits, and a critical hit doubles the dice but not the modifier", () => {
        degreesAre(worthOf(sword), { criticalSuccess: [0.05, 17], success: [0.5, 10], failure: [0.45, 0] });
    });

    test("a natural 1 always misses and beating AC by 10 is just a hit", () => {
        degreesAre(worthOf(sword, { foe: { ac: 5 } }), { criticalSuccess: [0.05, 17], success: [0.9, 10], failure: [0.05, 0] });
    });

    test("a natural 20 always hits and is critical", () => {
        degreesAre(worthOf(sword, { foe: { ac: 40 } }), { criticalSuccess: [0.05, 17], failure: [0.95, 0] });
    });

    test("critOn 19 makes a 19 critical", () => {
        //(9 x 10 + 2 x 17) / 20
        near(worthOf(sword, { hero: { critOn: 19 } }).direct, 6.2);
    });

    test("critOn 19 still misses on a 19 that does not reach AC", () => {
        //19 + 7 = 26, so only the 20 hits: 17 / 20
        near(worthOf(sword, { hero: { critOn: 19 }, foe: { ac: 27 } }).direct, 0.85);
    });

    test("graze deals its damage on a miss", () => {
        //5.85 + 0.45 x 4
        near(worthOf(sword, { hero: { weapons: [{ ...weapon("Sword", "melee"), graze: 4 }] } }).direct, 7.65);
    });
});

describe("damage spells", () => {
    test("a natural 1 does not fail a save that reaches the DC", () => {
        degreesAre(worthOf(cast("Sacred Flame"), { foe: withSaves({ dex: 30 }) }), { success: [1, 0] });
    });

    test("a natural 20 does not pass a save that falls short of the DC", () => {
        degreesAre(worthOf(cast("Sacred Flame"), { foe: withSaves({ dex: -20 }) }), { failure: [1, 9] });
    });

    test("Fireball deals 8d6, or half rounded down on a Dexterity save", () => {
        //Half of 28 is 14, less 1/4 for the odd totals
        degreesAre(worthOf(cast("Fireball", 3)), { success: [0.6, 13.75], failure: [0.4, 28] });
    });

    test("Shatter deals 3d8, or half rounded down on a Constitution save", () => {
        //Half of 13.5 is 6.75, less 1/4
        degreesAre(worthOf(cast("Shatter", 2)), { success: [0.5, 6.5], failure: [0.5, 13.5] });
    });

    test("higher slots add 1d6 to Fireball and 1d8 to Shatter for each level", () => {
        //10d6: 0.4 x 35 + 0.6 x 17.25
        near(worthOf(cast("Fireball", 5)).direct, 24.35);
        //4d8: 0.5 x 18 + 0.5 x 8.75
        near(worthOf(cast("Shatter", 3)).direct, 13.375);
    });

    test("Fireball and Shatter hit an area and Fire Bolt does not", () => {
        const areas = [cast("Fireball", 3), cast("Shatter", 2), cast("Fire Bolt")].map(o => worthOf(o).area);
        assert.deepEqual(areas, [true, true, false]);
    });

    test("an area spell adds up what each foe takes", () => {
        const others = [creature("nimble", "foe", withSaves({ dex: 30 }))];
        //0.4 x 28 + 0.6 x 13.75 = 19.45, and 13.75 for the one that always saves
        near(worthOf(cast("Fireball", 3, ["foe", "nimble"]), { others, order: ["hero", "ally", "foe", "nimble"] }).direct, 33.2);
    });

    test("Fire Bolt deals 2d10 on a hit and nothing on a miss", () => {
        degreesAre(worthOf(cast("Fire Bolt")), { criticalSuccess: [0.05, 22], success: [0.5, 11], failure: [0.45, 0] });
    });

    test("Sacred Flame deals 2d8 and nothing on a save", () => {
        degreesAre(worthOf(cast("Sacred Flame")), { success: [0.6, 0], failure: [0.4, 9] });
    });

    test("halfCantrips deals half, rounded down, on a miss or a save", () => {
        const hero = { casting: { dc: 15, toHit: 7, halfCantrips: true } };
        //6.6 + 0.45 x (5.5 - 0.25)
        near(worthOf(cast("Fire Bolt"), { hero }).direct, 8.9625);
        //3.6 + 0.6 x (4.5 - 0.25)
        near(worthOf(cast("Sacred Flame"), { hero }).direct, 6.15);
    });

    test("halfCantrips does not change a spell that uses a slot", () => {
        const hero = { casting: { dc: 15, toHit: 7, halfCantrips: true } };
        //(10 x 14 + 28) / 20
        near(worthOf(cast("Guiding Bolt", 1), { hero }).direct, 8.4);
    });
});

describe("Hold Person", () => {
    //Still held on the foe's turns and on those just before: 0.7, 0.49, 0.343
    const HELD = 1.533;
    const hold = (setting) => worthOf(cast("Hold Person", 2), setting);

    test("melee hits have advantage and are critical, less often as the save repeats", () => {
        near(hold({ usual: { ally: swings(1) } }).setUp, HELD * HELD_EDGE);
    });

    test("the save repeats at the end of the foe's turn, before an ally who acts after it", () => {
        //0.49 + 0.343 + 0.2401
        near(hold({ usual: { ally: swings(1) }, order: ["hero", "foe", "ally"] }).setUp, 1.0731 * HELD_EDGE);
    });

    test("ranged attacks have advantage without automatic criticals", () => {
        near(hold({ usual: { ally: shots } }).setUp, HELD * EDGE);
    });

    test("a paralyzed foe cannot attack", () => {
        near(hold({ usual: { foe: swings(1, "ally") } }).prevented, HELD * SWING);
    });

    test("a paralyzed foe fails Dexterity saves but not Constitution ones", () => {
        //Sacred Flame goes from 0.4 x 9 to 9
        near(hold({ usual: { ally: casts("Sacred Flame") } }).setUp, HELD * 5.4);
        near(hold({ usual: { ally: casts("Shatter", 2) } }).setUp, 0);
    });

    test("only humanoids are affected", () => {
        const beast = hold({ foe: { humanoid: false }, usual: { ally: swings(1), foe: swings(1, "ally") } });
        near(beast.setUp, 0);
        near(beast.prevented, 0);
    });
});

test("Blindness gives attackers advantage and the foe disadvantage while its Constitution saves fail", () => {
    const blind = worthOf(cast("Blindness/Deafness", 2), { ally: { attacksPerTurn: 2 }, usual: { ally: swings(2), foe: swings(1, "ally") } });
    //0.5 + 0.25 + 0.125 = 0.875
    near(blind.setUp, 0.875 * 2 * EDGE);
    near(blind.prevented, 0.875 * EDGE);
});

describe("Guiding Bolt", () => {
    test("a higher slot adds 1d6 for each level", () => {
        //5d6: (10 x 17.5 + 35) / 20
        near(worthOf(cast("Guiding Bolt", 2)).direct, 10.5);
    });

    test("a hit gives only the next attack advantage", () => {
        const usual = { ally: swings(2) };
        near(worthOf(cast("Guiding Bolt", 1), { ally: { attacksPerTurn: 2 }, usual }).setUp, 0.55 * EDGE);
    });

    test("the advantage lasts into the caster's own next turn", () => {
        near(worthOf(cast("Guiding Bolt", 1), { usual: { hero: swings(1) } }).setUp, 0.55 * EDGE);
    });
});

describe("Bless", () => {
    test("adds 1d4 to the attack rolls of each target for all three turns", () => {
        const bless = worthOf(cast("Bless", 1, ["hero", "ally"]), { usual: { hero: swings(1), ally: swings(1) } });
        //2.5 more faces hit for 10, so 1.25 an attack: three by the ally and two by the caster
        near(bless.setUp, 6.25);
        assert.deepEqual(bless.degrees, []);
    });

    test("adds 1d4 to saves", () => {
        const bless = worthOf(cast("Bless", 1, ["ally"]), { usual: { foe: casts("Sacred Flame", 0, "ally") } });
        //2.5 / 20 fewer failures x 9 x 3 turns
        near(bless.prevented, 3.375);
    });
});

describe("Shove", () => {
    test("the target uses the better of its Strength and Dexterity saves", () => {
        for (const saves of [{ str: 2, dex: 6 }, { str: 6, dex: 2 }]) {
            near(worthOf(shove, { foe: withSaves(saves) }).degrees.find(d => d.degree === "failure").chance, 0.4);
        }
    });

    test("costs one attack and gives the rest of the turn advantage in melee", () => {
        const push = worthOf(shove, { hero: { attacksPerTurn: 2 }, usual: { hero: swings(2) } });
        near(push.leftover, SWING);
        near(push.setUp, 0.4 * EDGE);
        near(push.total, 6.973);
    });

    test("ranged attacks and Fire Bolt have disadvantage against a prone foe", () => {
        near(worthOf(shove, { usual: { ally: shots } }).setUp, -0.4 * EDGE);
        //6.6 falls to (120 x 11 + 22) / 400 = 3.355
        near(worthOf(shove, { usual: { ally: casts("Fire Bolt") } }).setUp, -0.4 * 3.245);
    });

    test("the foe stands up at the start of its next turn", () => {
        const push = worthOf(shove, { order: ["hero", "foe", "ally"], usual: { ally: swings(1), foe: swings(1, "ally") } });
        near(push.setUp, 0);
        near(push.prevented, 0);
    });

    test("advantage and disadvantage together cancel out", () => {
        const push = worthOf(shove, {
            others: [creature("blinder", "hero")], order: ["hero", "blinder", "ally", "foe"], foe: withSaves({ con: -20 }),
            usual: { blinder: casts("Blindness/Deafness", 2), ally: shots },
        });
        //The blinded foe is hit with advantage, 8.6575, and falling prone takes that back to 5.85
        near(push.setUp, -0.4 * EDGE);
    });
});

describe("attacks in a turn", () => {
    test("a weapon attack leaves the others and a spell leaves none", () => {
        const setting = { hero: { attacksPerTurn: 3 }, usual: { hero: swings(3) } };
        near(worthOf(sword, setting).leftover, 2 * SWING);
        near(worthOf(cast("Fire Bolt"), setting).leftover, 0);
    });

    test("the usual attacks stop at times, even with attacks to spare", () => {
        near(worthOf(shove, { hero: { attacksPerTurn: 3 }, usual: { hero: swings(1) } }).leftover, SWING);
    });

    test("a creature never makes more attacks than it has, whatever times says", () => {
        const setting = { hero: { attacksPerTurn: 2 }, ally: { attacksPerTurn: 2 } };
        near(worthOf(sword, { ...setting, usual: { hero: swings(5) } }).leftover, SWING);
        //2 attacks x 3 turns x 1.25
        near(worthOf(cast("Bless", 1, ["ally"]), { ...setting, usual: { ally: swings(5) } }).setUp, 7.5);
    });

    test("what flips the answer is only an attack the creature has", () => {
        //Bless is worth 3.75 for each attack the ally makes a turn, so passing Fire Bolt's 6.6 takes 2
        const flipFor = attacksPerTurn => whatFlips(fight([cast("Bless", 1, ["ally"]), cast("Fire Bolt")],
            { ally: { attacksPerTurn }, usual: { ally: swings(1) } })).flip;
        assert.deepEqual(flipFor(2), { by: "attacks", who: ["ally"], times: 2 });
        assert.equal(flipFor(1), null);
    });
});

test("each option says who rolls", () => {
    const rolls = [sword, cast("Fire Bolt"), cast("Hold Person", 2), shove, cast("Bless", 1, ["ally"])].map(o => worthOf(o).rolls);
    assert.deepEqual(rolls, ["attack", "attack", "save", "save", null]);
});

test("the winner is the option with the larger total", () => {
    const { winner, difference } = compareWorth(fight([cast("Fire Bolt"), cast("Fireball", 3)]));
    assert.equal(winner, 1);
    //19.45 - 6.6
    near(difference, 12.85);
});

test("inputs are not changed and asking twice gives the same answer", () => {
    const { rules, ...input } = fight([cast("Hold Person", 2), shove], { usual: { ally: swings(1), foe: swings(1, "ally") } });
    const before = structuredClone(input);
    const first = structuredClone(compareWorth({ rules, ...input }));
    assert.deepEqual(compareWorth({ rules, ...input }), first);
    assert.deepEqual(input, before);
});
