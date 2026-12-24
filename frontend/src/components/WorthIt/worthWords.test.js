import { describe, expect, test } from "vitest";
import {
    amount, attackerLines, avoidedLine, catchUpLine, costWarning, headline, healthLine, optionNames, resultLabel, unattackedLines,
} from "./worthWords";

const NAMES = ["Fear", "Fireball"];
const comparison = (overrides = {}) => ({
    winner: 1, difference: 12.34, winnerWithinHealth: 1, catchUp: null,
    options: [{ name: "Fear", gainPerAttack: 0.6, pastHealth: [] }, { name: "Fireball", gainPerAttack: 0, pastHealth: [] }],
    ...overrides,
});

test("the headline names the winner first, by how much", () => {
    expect(headline(comparison(), NAMES)).toBe("Fireball deals 12.3 more damage than Fear.");
    expect(headline(comparison({ winner: 0 }), NAMES)).toBe("Fear deals 12.3 more damage than Fireball.");
});

test("a tie is called one", () => {
    expect(headline(comparison({ winner: null }), NAMES)).toBe("Fear and Fireball deal about the same damage.");
});

test("a rounding error never shows as minus zero", () => {
    expect(amount(-0.0001)).toBe("0.0");
});

describe("what the loser would need", () => {
    test("a debuff counts the attacks it improves", () => {
        const line = catchUpLine(comparison({ catchUp: { by: "attacks", has: 1, needed: 9 } }), NAMES);
        expect(line).toBe("Fear improves 1 attack by about 0.6 damage each. It would need to improve 9 to draw level.");
    });

    test("an area counts the enemies it catches", () => {
        const line = catchUpLine(comparison({ winner: 0, catchUp: { by: "targets", has: 1, needed: 3 } }), NAMES);
        expect(line).toBe("Fireball would draw level if it caught 3 enemies instead of 1.");
    });
});

describe("damage past an enemy's hit points", () => {
    const past = (winnerWithinHealth) => healthLine(comparison({
        winnerWithinHealth, options: [{ pastHealth: [] }, { pastHealth: ["Goblin"] }],
    }), NAMES);

    test("nothing is said when nobody runs out", () => {
        expect(healthLine(comparison(), NAMES)).toBeNull();
    });

    test("it says so when the answer would change", () => {
        expect(past(0)).toContain("Fear comes out ahead");
        expect(past(1)).toContain("The answer is the same");
        expect(past(null)).toContain("about level");
    });
});

describe("who makes use of a weakened enemy", () => {
    const ogre = { id: "f1", name: "Ogre" };
    const fighter = { id: "h1", name: "Fighter" };

    test("how often they attack, and whether that is before it acts", () => {
        const usual = { h1: { times: 2, targetId: "f1" } };
        expect(attackerLines([ogre], [fighter], usual, ["h1", "f1"])).toEqual(["Attacking Ogre: Fighter (2 a turn, before it acts)."]);
        expect(attackerLines([ogre], [fighter], usual, ["f1", "h1"])[0]).toContain("after it acts");
    });

    test("it warns only when nobody does", () => {
        expect(unattackedLines([ogre], [fighter], { h1: null })[0]).toContain("Nobody usually attacks Ogre");
        expect(attackerLines([ogre], [fighter], { h1: null }, ["h1", "f1"])).toEqual([]);
        expect(unattackedLines([ogre], [fighter], { h1: { times: 2, targetId: "f1" } })).toEqual([]);
    });
});

test("two ranks of one spell are told apart by rank, two targets by letter", () => {
    const options = [{ name: "Fear" }, { name: "Fear" }];
    expect(optionNames(options, [{ castRank: 1 }, { castRank: 3 }])).toEqual(["Fear (rank 1)", "Fear (rank 3)"]);
    expect(optionNames(options, [{ castRank: 1 }, { castRank: 1 }])).toEqual(["Fear (A)", "Fear (B)"]);
});

describe("each result says who did well", () => {
    test("a saving throw belongs to the target", () => {
        expect(resultLabel("criticalSuccess", "save")).toBe("Target critically saves");
        expect(resultLabel("failure", "save")).toBe("Target fails to save");
    });

    test("an attack hits or misses", () => {
        expect(resultLabel("criticalSuccess", "attack")).toBe("Critical hit");
        expect(resultLabel("criticalFailure", "attack")).toBe("Critical miss");
    });

    test("a skill check succeeds or fails", () => {
        expect(resultLabel("success", "skill")).toBe("Success");
    });

    test("a flat check is lost whatever is rolled", () => {
        expect(resultLabel("flatCheckFailed", "attack")).toBe("Lost to a flat check");
    });
});

describe("damage the party avoids", () => {
    test("saved or cost, and never counted in the total", () => {
        expect(avoidedLine(3.14)).toBe("It also spares your party 3.1 damage, which is not added above.");
        expect(avoidedLine(-2)).toBe("It also costs your party 2.0 damage, which is not taken off above.");
    });

    test("nothing is said about next to nothing", () => {
        expect(avoidedLine(0.01)).toBeNull();
    });
});

test("an action the hero cannot afford this turn is pointed out", () => {
    expect(costWarning({ name: "Fireball", cost: 2, actionsAvailable: 1 })).toBe("Fireball takes 2 actions and only 1 are left.");
    expect(costWarning({ name: "Fireball", cost: 2, actionsAvailable: 2 })).toBeNull();
});
