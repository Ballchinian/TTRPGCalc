import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { compareWorth } from "../../../modules/worth/worth.js";
import { makeCatalog } from "../../../modules/encounter/catalog.ts";
import { mage, fighter, ogre, longsword, fear } from "../encounter/branches/fixtures.js";

/*
    What already stands on the board, and what an option can leave behind. The Strike averages these
    sums use are listed at the top of compareWorth.test.js.
*/

const near = (actual, expected, label = "value") =>
    assert.ok(Math.abs(actual - expected) < 0.001, `${label}: ${actual} is not ${expected}`);

const flat = (amount, extra = {}) => ({ type: "damage", damageType: "fire", number: { numRolled: 0, diceRolled: 1, modifier: amount }, ...extra });
const leaves = (condition, adjustBy, extra = {}) => ({
    type: "addCondition", condition, adjustBy, target: "targetCharacters", duration: { type: "rounds", remaining: 10 }, ...extra,
});

const spell = (name, targetStat, outcomes, overrides = {}) => ({
    name, category: "spell", rank: 1, type: "roll", targetType: "single", actionCost: 2, traits: [],
    check: { actorStat: "dc", targetStat },
    outcomes: Object.fromEntries(["criticalSuccess", "success", "failure", "criticalFailure"]
        .map(degree => [degree, { effects: outcomes[degree] ?? [] }])),
    ...overrides,
});

const helpless = ["paralyzed", "unconscious", "restrained"];

const spells = [
    { ...fear(), actionCost: 2 },
    spell("Burst", "reflex",
        { criticalSuccess: [flat(20)], success: [flat(20)], failure: [flat(20)], criticalFailure: [flat(20)] }, { targetType: "aoe" }),
    spell("Ignite", "reflex", { failure: [flat(10, { category: "persistent", multiplier: 1, recoveryDC: 15 })] }),
    spell("Slow", "fortitude", { failure: [leaves("slowed", 1)], criticalFailure: [leaves("slowed", 2)] }),
    spell("Distract", "will", { failure: [leaves("off-guard", 1, {
        against: "opponent", consumedByIncomingStrike: true, duration: { type: "endOfNextTurn" },
    })] }, { actionCost: 1 }),
    ...helpless.map(condition => spell(`Hold ${condition}`, "fortitude",
        { failure: [leaves(condition, 1)], criticalFailure: [leaves(condition, 1)] })),
];

const cast = (name, targetIds = ["ogre"]) => ({ type: "spell", name, targetIds });
const act = (name, targetIds = ["ogre"]) => ({ type: "global_action", name, targetIds });
const strikes = (times, targetId = "ogre") => ({ type: "weapon", name: "Longsword", times, targetId });

const catalog = makeCatalog({ weapons: [longsword()], spells });

const compare = (first, second, overrides = {}) => compareWorth({
    combatants: [mage(), fighter(), ogre()], order: ["mage", "fighter", "ogre"], heroId: "mage", catalog,
    usual: { fighter: strikes(1) }, options: [first, second], ...overrides,
});

const withStats = (char, stats) => ({ ...char, stats: { ...char.stats, ...stats } });
const under = (char, slug) => ({ ...char, effects: [{ slug, value: 1, duration: { type: "manual" } }] });
const facing = (foe, caster = mage()) => ({ combatants: [caster, fighter(), foe] });
const duel = (hero, usual) => ({ combatants: [hero, ogre()], order: ["fighter", "ogre"], heroId: "fighter", usual });

describe("what lasts only part of the three turns", () => {
    //Athletics +40 always holds the ogre, so it is off-guard for the grappler's first two turns only.
    //At AC 16 rather than 18 a Strike averages 5.95 not 4.675 at -5, and 10.2 not 8.5 at no penalty
    test("promise 2: a grapple ends with the grappler's next turn", () => {
        const wrestler = withStats(fighter(), { skills: { athletics: 40 } });
        const { options: [grapple] } = compare(act("Grapple"), act("Grapple"), duel(wrestler, { fighter: strikes(1) }));
        near(grapple.setUp, 1.275 + 1.7, "setUp");
    });

    //1d8 on the first hit: 4.5 from the opening Strike, then 2.475 on the 25% it is still unspent
    test("promise 1: a once-per-turn die is counted on the second Strike only as often as the first missed", () => {
        const ranger = { ...fighter(), classOption: { feature: "ranger", config: { precisionDie: { numRolled: 1, diceRolled: 8 } } } };
        const prey = { ...under(ogre(), "hunted-prey"), immunities: ["mental"] };
        const { options: [demoralize] } = compare(act("Demoralize"), act("Demoralize"),
            { ...duel(ranger, { fighter: strikes(2) }), combatants: [ranger, prey] });
        near(demoralize.leftover, 8.5 + 4.675 + 4.5 + 0.61875, "leftover");
    });

    test("promise 6: an area that catches the hero's own side counts against what it prevents", () => {
        const { options: [burst, careful] } = compare(cast("Burst", ["ogre", "fighter"]), cast("Burst"));
        near(burst.direct, careful.direct, "direct");
        assert.ok(burst.prevented < careful.prevented);
    });
});

describe("nothing to work with", () => {
    test("promise 5: with no usual turns an option is worth only its own damage", () => {
        const { options: [scare, blast], catchUp } = compare(cast("Fear"), cast("Burst"), { usual: {} });
        near(scare.total, 0);
        near(scare.prevented, 0);
        near(blast.total, 18.5);
        //No attack gains anything, so no number of them would draw level
        assert.equal(catchUp, null);
    });

    test("promise 8: a fighter already at 0 HP makes no use of Fear", () => {
        const down = withStats(fighter(), { currentHealth: 0 });
        const [scare] = compare(cast("Fear"), cast("Burst"), { combatants: [mage(), down, ogre()] }).options;
        near(scare.setUp, 0);
    });

    test("promise 1: the inputs are left alone and the answer repeats", () => {
        const input = {
            combatants: [mage(), fighter(), ogre()], order: ["mage", "fighter", "ogre"], heroId: "mage",
            usual: { fighter: strikes(1), ogre: strikes(2, "fighter") }, options: [cast("Fear"), cast("Ignite")],
        };
        const before = structuredClone({ ...input, spells });
        const first = compareWorth({ ...input, catalog });
        assert.deepEqual({ ...input, spells }, before);
        assert.deepEqual(compareWorth({ ...input, catalog }), first);
    });
});

describe("what the enemy shrugs off", () => {
    for (const immunity of ["fear", "emotion", "mental"]) {
        test(`promise 11: Fear is worth nothing against immunity to ${immunity}`, () => {
            const usual = { fighter: strikes(1), ogre: strikes(1, "fighter") };
            const [scare] = compare(cast("Fear"), cast("Burst"), { ...facing({ ...ogre(), immunities: [immunity] }), usual }).options;
            near(scare.total, 0);
            near(scare.prevented, 0);
        });
    }

    test("promise 3: resistance comes off each degree, never below none", () => {
        //Half is 10, all of it resisted: 0.45 x 5 + 0.15 x 25
        const fireproof = { ...ogre(), resistances: [{ damageType: "fire", value: 15 }] };
        near(compare(cast("Burst"), cast("Fear"), facing(fireproof)).options[0].direct, 6);
    });

    test("promise 3: resistance to the fighter's sword shrinks what Fear sets up", () => {
        //A hit deals 3.5 and a critical 12, so each point of AC is worth 0.6: 0.27 + 0.81 + 0.18
        const tough = { ...ogre(), resistances: [{ damageType: "slashing", value: 5 }] };
        near(compare(cast("Fear"), cast("Burst"), facing(tough)).options[0].setUp, 1.26);
    });
});

describe("persistent damage", () => {
    test("promise 12: it lands three times, fading by the flat check", () => {
        //10 x (1 + 0.7 + 0.49), 45% of the time
        const [burn] = compare(cast("Ignite"), cast("Fear")).options;
        near(burn.direct, 0);
        near(burn.setUp, 9.855);
        near(burn.degrees.find(d => d.degree === "failure").worth, 21.9);
    });

    test("promise 12: resistance applies each time it lands", () => {
        const fireproof = { ...ogre(), resistances: [{ damageType: "fire", value: 4 }] };
        near(compare(cast("Ignite"), cast("Fear"), facing(fireproof)).options[0].setUp, 5.913);
    });
});

describe("lost actions", () => {
    //The ogre's three swings at AC 20 average 7.6, 4.275 and 1.9
    const swinging = (times) => ({ usual: { ogre: strikes(times, "fighter") } });

    test("promise 8: slowed takes the last attacks of every turn", () => {
        //Fortitude +11 fails on 30% and critically on 5%: 0.3 x 3 x 1.9 + 0.05 x 3 x 6.175
        const [slow] = compare(cast("Slow"), cast("Burst"), swinging(3)).options;
        near(slow.prevented, 2.63625);
        near(slow.total, 0);
    });

    for (const condition of helpless) {
        test(`promise 8: an enemy left ${condition} does not attack`, () => {
            //35% of three turns at 7.6
            near(compare(cast(`Hold ${condition}`), cast("Burst"), swinging(1)).options[0].prevented, 7.98);
        });
    }
});

describe("Trip", () => {
    //+20 against Reflex DC 16 is 75 / 20 / 5 / 0, so the wrestler never falls over
    const wrestler = withStats(fighter(), { skills: { athletics: 20 } });

    test("promises 4 and 8: it helps this turn's Strikes, and the ogre stands before the next", () => {
        const [trip] = compare(act("Trip"), cast("Burst"), duel(wrestler, { fighter: strikes(2) })).options;
        near(trip.direct, 2.625);
        near(trip.leftover, 7.225);
        //95% of 1.275 at -5 and 0.85 at -10
        near(trip.setUp, 2.01875);
        assert.equal(trip.attacksHelped, 2);
    });

    test("promise 8: standing costs a third attack but not an only one", () => {
        const prevented = (times) =>
            compare(act("Trip"), cast("Burst"), duel(wrestler, { ogre: strikes(times, "fighter") })).options[0].prevented;
        near(prevented(3), 1.805);
        near(prevented(1), 0);
    });

    test("promise 14: a foe already off-guard gains nothing from prone", () => {
        const [trip] = compare(act("Trip"), cast("Burst"), { ...duel(wrestler, { fighter: strikes(2) }), foesOffGuard: true }).options;
        near(trip.leftover, 9.35);
        near(trip.setUp, 0);
    });
});

describe("a condition good for one Strike", () => {
    test("promise 10: the first Strike spends it", () => {
        //DC 18 against Will +8 fails on 40%, and only the Strike at no penalty gains 1.7
        const [trick] = compare(cast("Distract"), cast("Burst"), duel(fighter(), { fighter: strikes(2) })).options;
        near(trick.setUp, 0.68);
        assert.equal(trick.attacksHelped, 1);
        near(trick.gainPerAttack, 0.68);
    });
});

describe("flat checks", () => {
    const bold = withStats(fighter(), { skills: { intimidation: 9 } });
    const other = { ...ogre(), id: "ogre2", name: "Ogre 2" };

    //13.175 for the two Strikes, cut to 80% and to 50%
    for (const [slug, leftover] of [["concealed", 10.54], ["hidden", 6.5875]]) {
        test(`promises 5 and 13: two Strikes at a ${slug} ogre, while another is frightened`, () => {
            const [shout] = compare(act("Demoralize", ["ogre2"]), cast("Burst"), {
                combatants: [bold, under(ogre(), slug), other], order: ["fighter", "ogre", "ogre2"], heroId: "fighter",
                usual: { fighter: strikes(2) },
            }).options;
            near(shout.leftover, leftover);
            near(shout.setUp, 0, "nobody attacks the frightened one");
        });
    }

    test("promise 13: a grabbed caster loses one spell in five", () => {
        const { options: [scare, blast] } = compare(cast("Fear"), cast("Burst"), facing(ogre(), under(mage(), "grabbed")));
        near(scare.setUp, 1.428);
        near(blast.direct, 14.8);
    });

    test("promise 13: a grabbed fighter's Demoralize is no spell and is never lost", () => {
        const [shout] = compare(act("Demoralize"), cast("Burst"), duel(under(bold, "grabbed"), { fighter: strikes(2) })).options;
        near(shout.setUp, 1.0625);
    });
});
