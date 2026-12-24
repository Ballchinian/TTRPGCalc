import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { compareWorth } from "../../../modules/worth/worth.ts";
import { makeCatalog } from "../../../modules/encounter/catalog.ts";
import { mage, fighter, ogre, longsword, fear } from "../encounter/branches/fixtures.js";

//Longsword on the ogre at AC 18, 17, 16, 15: 8.5, 9.35, 10.2, 11.05; at -5: 4.675, 5.1, 5.95, 6.8; at -10: 2.55, 2.975, 3.4
//Longsword from the ogre (1d8+5) on the fighter's AC 20: 7.6, and 6.65, 5.7, 5.225 at frightened 1, 2, 3

const near = (actual, expected, label = "value") =>
    assert.ok(Math.abs(actual - expected) < 0.001, `${label}: ${actual} is not ${expected}`);

const fire = (amount) => ({ effects: [{ type: "damage", damageType: "fire", number: { numRolled: 0, diceRolled: 1, modifier: amount } }] });

const burst = (amount, overrides = {}) => ({
    name: `Burst ${amount}`, category: "spell", rank: 1, type: "roll", targetType: "aoe", actionCost: 2, traits: [],
    check: { actorStat: "dc", targetStat: "reflex" },
    outcomes: { criticalSuccess: fire(amount), success: fire(amount), failure: fire(amount), criticalFailure: fire(amount) },
    ...overrides,
});

const catalog = makeCatalog({
    weapons: [longsword()],
    spells: [{ ...fear(), actionCost: 2 }, burst(2), burst(6), burst(10), burst(20),
        burst(20, { name: "Bolt", targetType: "single" }), burst(20, { name: "Storm", actionCost: 3 })],
});

const cast = (name, targetIds = ["ogre"]) => ({ type: "spell", name, targetIds });
const strikes = (times, targetId = "ogre") => ({ type: "weapon", name: "Longsword", times, targetId });
const demoralize = { type: "global_action", name: "Demoralize", targetIds: ["ogre"] };

const party = { combatants: [mage(), fighter(), ogre()], order: ["mage", "fighter", "ogre"], heroId: "mage", catalog };

const compare = (first, second, overrides = {}) =>
    compareWorth({ ...party, usual: { fighter: strikes(1) }, options: [first, second], ...overrides });

const degreesAre = (option, expected) => {
    assert.equal(option.degrees.length, 4);
    for (const [name, [chance, worth]] of Object.entries(expected)) {
        const found = option.degrees.find(d => d.degree === name);
        near(found.chance, chance, `${name} chance`);
        near(found.worth, worth, `${name} worth`);
    }
};

const withSkill = (char, skill, value) => ({ ...char, stats: { ...char.stats, skills: { ...char.stats.skills, [skill]: value } } });
const withSaves = (char, saves) => ({ ...char, stats: { ...char.stats, saves: { ...char.stats.saves, ...saves } } });

describe("Fear against an area spell", () => {
    const fearOrBurst = (overrides) => compare(cast("Fear"), cast("Burst 10"), overrides);

    test("promise 5: Fear is worth the extra damage the fighter deals while it lasts", () => {
        const [scare] = fearOrBurst().options;
        //0.45 x 0.85 + 0.45 x (1.7 + 0.85) + 0.05 x (2.55 + 1.7 + 0.85)
        near(scare.setUp, 1.785);
        near(scare.direct, 0);
        near(scare.leftover, 0);
    });

    test("promise 7: each degree of Fear has its chance and what it adds", () => {
        degreesAre(fearOrBurst().options[0],
            { criticalSuccess: [0.05, 0], success: [0.45, 0.85], failure: [0.45, 2.55], criticalFailure: [0.05, 5.1] });
    });

    test("promise 3: a basic save deals none, half, full and double", () => {
        const blast = fearOrBurst().options[1];
        //Reflex +6 against DC 19 is 5 / 35 / 45 / 15: 0.35 x 5 + 0.45 x 10 + 0.15 x 20
        near(blast.direct, 9.25);
        near(blast.setUp, 0);
    });

    test("the winner is the option with the larger total", () => {
        const { options, winner, difference } = fearOrBurst();
        assert.deepEqual(options.map(o => [o.name, o.cost]), [["Fear", 2], ["Burst 10", 2]]);
        assert.equal(winner, 1);
        near(difference, 7.465);
    });

    test("promise 15: the gain is shared over every attack some degree helped", () => {
        const [scare] = fearOrBurst().options;
        //Only a critical failure reaches the third turn
        assert.equal(scare.attacksHelped, 3);
        near(scare.gainPerAttack, 0.595);
    });

    test("promise 15: a losing debuff needs enough helped attacks to draw level", () => {
        //9.25 / 0.595 = 15.5
        assert.deepEqual(fearOrBurst().catchUp, { by: "attacks", needed: 16, has: 3 });
    });

    test("promise 6: damage the ogre no longer deals is reported apart from the total", () => {
        const [scare] = fearOrBurst({ usual: { fighter: strikes(1), ogre: strikes(1, "fighter") } }).options;
        //0.45 x 0.95 + 0.45 x (1.9 + 0.95) + 0.05 x (7.6 fleeing + 1.9 + 0.95)
        near(scare.prevented, 2.2325);
        near(scare.total, 1.785);
    });

    test("promise 2: frightened drops before the fighter acts when the ogre goes between them", () => {
        const [scare] = fearOrBurst({ order: ["fighter", "mage", "ogre"] }).options;
        //0.45 x 0.85 + 0.05 x (1.7 + 0.85)
        near(scare.setUp, 0.51);
        assert.equal(scare.attacksHelped, 2);
    });
});

describe("what is left of the hero's turn", () => {
    const bold = withSkill(fighter(), "intimidation", 9);
    const alone = { combatants: [bold, ogre()], order: ["fighter", "ogre"], heroId: "fighter", usual: { fighter: strikes(2) } };

    test("promise 4: a one-action Demoralize leaves two Strikes and a two-action spell leaves one", () => {
        const { options: [shout, blast], winner, difference } = compare(demoralize, cast("Burst 20"), alone);
        assert.deepEqual([shout.cost, blast.cost], [1, 2]);
        near(shout.leftover, 13.175);
        //Success 50% x 1.275, critical success 10% x (2.975 + 1.275 on the next turn)
        near(shout.setUp, 1.0625);
        near(shout.total, 14.2375);
        assert.equal(shout.attacksHelped, 4);
        //The fighter's DC 18 makes the save 5 / 40 / 45 / 10
        near(blast.direct, 17);
        near(blast.leftover, 8.5);
        assert.equal(winner, 1);
        near(difference, 11.2625);
    });

    test("promise 4: an option costing all three actions leaves no Strike", () => {
        const [storm] = compare(cast("Storm"), demoralize, alone).options;
        near(storm.leftover, 0);
        near(storm.total, 17);
    });

    test("promise 4: the usual attacks stop at times, even with actions to spare", () => {
        const [shout] = compare(demoralize, cast("Storm"), { ...alone, usual: { fighter: strikes(1) } }).options;
        near(shout.leftover, 8.5);
    });

    test("promise 4: Strikes after an attack carry the penalty it left", () => {
        const sword = { type: "weapon", name: "Longsword", targetIds: ["ogre"] };
        const { options: [swing], winner, difference } = compare(sword, demoralize, alone);
        near(swing.direct, 8.5);
        near(swing.leftover, 7.225);
        assert.equal(winner, 0);
        near(difference, 1.4875);
    });
});

test("each option says who rolls, so its results can be worded for them", () => {
    const kinds = (first, second) => compare(first, second).options.map(o => o.rolls);
    assert.deepEqual(kinds(cast("Fear"), demoralize), ["save", "skill"]);
    assert.deepEqual(kinds({ ...strikes(1), targetIds: ["ogre"] }, cast("Burst 10")), ["attack", "save"]);
});

describe("level options", () => {
    test("two identical options have no winner and nothing to catch up", () => {
        const result = compare(cast("Burst 10"), cast("Burst 10"));
        assert.equal(result.winner, null);
        assert.equal(result.winnerWithinHealth, null);
        assert.equal(result.catchUp, null);
        near(result.difference, 0);
    });

    test("totals 0.01 apart are level", () => {
        //Reflex +19 halves on 40% and fails only on a natural 1: 0.4 x 1 + 0.05 x 2 = 0.5, against Fear's 0.51
        const result = compare(cast("Fear"), cast("Burst 2"), {
            combatants: [mage(), fighter(), withSaves(ogre(), { reflex: 19 })], order: ["fighter", "mage", "ogre"],
        });
        near(result.difference, 0.01);
        assert.equal(result.winner, null);
    });

    test("totals 0.065 apart are not", () => {
        const result = compare(cast("Fear"), cast("Burst 2"));
        near(result.difference, 0.065);
        assert.equal(result.winner, 1);
    });
});

describe("several enemies", () => {
    const second = { ...ogre(), id: "ogre2", name: "Ogre 2" };
    const crowd = { combatants: [mage(), fighter(), ogre(), second], order: ["mage", "fighter", "ogre", "ogre2"], usual: {} };

    test("promise 15: a losing area spell needs more enemies in it", () => {
        //5.55 an enemy against Bolt's 18.5 is 3.3 enemies
        const { options: [blast], catchUp } = compare(cast("Burst 6", ["ogre", "ogre2"]), cast("Bolt"), crowd);
        near(blast.direct, 11.1);
        assert.deepEqual(catchUp, { by: "targets", needed: 4, has: 2 });
    });

    test("promise 7: the odds of an area spell are the average of its targets'", () => {
        const combatants = [mage(), fighter(), ogre(), withSaves(second, { reflex: 19 })];
        const [blast] = compare(cast("Burst 20", ["ogre", "ogre2"]), cast("Bolt"), { ...crowd, combatants }).options;
        //The nimble one saves 55 / 40 / 5 / 0
        near(blast.direct, 23.5);
        degreesAre(blast, { criticalSuccess: [0.3, 0], success: [0.375, 10], failure: [0.25, 20], criticalFailure: [0.075, 40] });
    });

    test("promise 9: damage past an enemy's current HP can change the winner", () => {
        const weak = (char) => ({ ...char, stats: { ...char.stats, currentHealth: 10 } });
        const combatants = [mage(), fighter(), weak(ogre()), weak(second)];
        const { options: [bolt, blast], winner, winnerWithinHealth } =
            compare(cast("Bolt"), cast("Burst 6", ["ogre", "ogre2"]), { ...crowd, combatants });
        near(bolt.total, 18.5);
        near(bolt.totalWithinHealth, 10);
        near(blast.totalWithinHealth, 11.1);
        assert.deepEqual(bolt.pastHealth, ["Ogre"]);
        assert.deepEqual(blast.pastHealth, []);
        assert.equal(winner, 0);
        assert.equal(winnerWithinHealth, 1);
    });
});
