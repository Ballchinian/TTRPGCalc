import { describe, test, expect } from "vitest";
import {
    degreeOfSuccess, counteracts, reachOfOutcome, effectDefence,
    counteractModifier, outcomeChances, mostLikelyOutcome, DEFAULT_COUNTERACT_DC,
} from "./counteract";
import backendSuccessTable from "../../../backend/utility/successTable.js";

/*
    Dispelling a debuff decides how much the debuff was worth, so the rank comparison has to be exact:
    reaching one rank too far strips effects that should have survived, and one rank too short leaves
    a caster looking weaker than they are. The last block keeps the degree-of-success copy in step with
    the resolver's, which is the same parity guard the hp pool and condition source mirrors carry.
*/

describe("what each degree reaches", () => {
    test("a critical success strips anything up to three ranks above you", () => {
        expect(counteracts("criticalSuccess", 3, 6)).toBe(true);
        expect(counteracts("criticalSuccess", 3, 7)).toBe(false);
    });

    test("a success strips one rank above you", () => {
        expect(counteracts("success", 3, 4)).toBe(true);
        expect(counteracts("success", 3, 5)).toBe(false);
    });

    test("a failure only strips something below you", () => {
        expect(counteracts("failure", 3, 2)).toBe(true);
        expect(counteracts("failure", 3, 3)).toBe(false);
    });

    test("a critical failure strips nothing at all", () => {
        expect(counteracts("criticalFailure", 10, 1)).toBe(false);
        expect(reachOfOutcome("criticalFailure", 10)).toBeNull();
    });

    test("reachOfOutcome names the rank the degree got to", () => {
        expect(reachOfOutcome("criticalSuccess", 4)).toBe(7);
        expect(reachOfOutcome("success", 4)).toBe(5);
        expect(reachOfOutcome("failure", 4)).toBe(3);
    });
});

describe("what an effect defends itself with", () => {
    test("a spell records the rank it was cast at and the caster's DC", () => {
        expect(effectDefence({ counteract: { rank: 4, dc: 27 } })).toEqual({ rank: 4, dc: 27, recorded: true });
    });

    test("a condition applied by hand recorded neither, and says so", () => {
        const d = effectDefence({ slug: "frightened" });
        expect(d).toEqual({ rank: 1, dc: DEFAULT_COUNTERACT_DC, recorded: false });
    });
});

test("counteractModifier: a caster rolls their spell attack, which is the spell DC minus 10", () => {
    expect(counteractModifier({ stats: { attributes: { dc: 27 } } })).toBe(17);
    expect(counteractModifier(null)).toBe(-10);
});

describe("the odds shown where nothing is rolled", () => {
    test("the four degrees always add up to the whole die", () => {
        const chances = outcomeChances(25, 10);
        expect(Object.values(chances).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
    });

    test("a modifier that beats the DC outright still fails on a natural 1", () => {
        const chances = outcomeChances(10, 30);
        expect(chances.criticalSuccess).toBeCloseTo(19 / 20, 10);
        expect(chances.success).toBeCloseTo(1 / 20, 10);
    });

    test("mostLikelyOutcome picks the degree the die lands on most often", () => {
        expect(mostLikelyOutcome(10, 30)).toBe("criticalSuccess");
        expect(mostLikelyOutcome(40, 0)).toBe("criticalFailure");
    });
});

describe("parity with the resolver's degree of success", () => {
    test("agrees on every roll, DC and modifier", () => {
        for (let dc = 5; dc <= 40; dc++) {
            for (let mod = -5; mod <= 25; mod++) {
                for (let roll = 1; roll <= 20; roll++) {
                    expect(degreeOfSuccess(dc, mod, roll), `DC ${dc} mod ${mod} roll ${roll}`)
                        .toBe(backendSuccessTable(dc, mod, roll));
                }
            }
        }
    });
});
