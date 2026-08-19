import { describe, test, expect } from "vitest";
import { summarizeSession, isExpectedValueOnly, roundNumbers } from "./recapSummary";

/*
    Both the recap page and the compact panel in the simulator quote these figures, so a difference
    between them would be two numbers for one fight.
*/

const target = (overrides = {}) => ({ name: "Goblin", damageTaken: 0, healingReceived: 0, ...overrides });

const entry = (overrides = {}) => ({
    actorName: "Ezren",
    actionName: "Fear",
    targets: [target()],
    totalDamage: 0,
    totalLuckDelta: null,
    totalOffGuardGain: null,
    conditionBreakdown: {},
    ...overrides,
});

describe("roundNumbers", () => {
    test("reads newest first", () => {
        expect(roundNumbers({ 1: [], 3: [], 2: [] })).toEqual([3, 2, 1]);
    });

    test("copes with no recap at all", () => {
        expect(roundNumbers(undefined)).toEqual([]);
    });
});

describe("summarizeSession", () => {
    test("adds damage and actions across every round", () => {
        const session = summarizeSession({
            1: [entry({ totalDamage: 10 }), entry({ totalDamage: 5 })],
            2: [entry({ totalDamage: 7 })],
        });

        expect(session.totalDamage).toBe(22);
        expect(session.actionCount).toBe(3);
        expect(session.roundCount).toBe(2);
    });

    test("leaves luck and off-guard null when the fight produced neither", () => {
        const session = summarizeSession({ 1: [entry({ totalDamage: 10 })] });

        expect(session.luckDelta).toBeNull();
        expect(session.offGuardGain).toBeNull();
    });

    test("adds up luck and off-guard when they are there", () => {
        const session = summarizeSession({
            1: [entry({ totalLuckDelta: 4, totalOffGuardGain: 3 })],
            2: [entry({ totalLuckDelta: -6, totalOffGuardGain: 2 })],
        });

        expect(session.luckDelta).toBe(-2);
        expect(session.offGuardGain).toBe(5);
    });

    test("ranks conditions by how far they moved damage, either way", () => {
        const session = summarizeSession({
            1: [entry({ conditionBreakdown: { frightened: 12, "off-guard": 4 } })],
            2: [entry({ conditionBreakdown: { frightened: -2, slowed: -20 } })],
        });

        expect(session.conditionBreakdown).toEqual([["slowed", -20], ["frightened", 10], ["off-guard", 4]]);
        expect(session.topCondition).toEqual(["slowed", -20]);
    });

    test("has no top condition when nothing moved damage", () => {
        expect(summarizeSession({ 1: [entry()] }).topCondition).toBeNull();
    });
});

describe("isExpectedValueOnly", () => {
    test("true when every target was resolved on expected values", () => {
        expect(isExpectedValueOnly([entry()])).toBe(true);
    });

    test("false as soon as one target carries a rolled or chosen outcome", () => {
        const rolled = entry({ targets: [target(), target({ outcomeKey: "success" })] });

        expect(isExpectedValueOnly([entry(), rolled])).toBe(false);
    });

    test("a session mixing modes is not expected-value only", () => {
        const session = summarizeSession({
            1: [entry()],
            2: [entry({ targets: [target({ outcomeKey: "criticalSuccess" })] })],
        });

        expect(session.avgOnly).toBe(false);
    });
});
