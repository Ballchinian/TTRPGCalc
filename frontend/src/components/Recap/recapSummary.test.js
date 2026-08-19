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

    test("leaves luck null and the hypotheses empty when the fight produced neither", () => {
        const session = summarizeSession({ 1: [entry({ totalDamage: 10 })] });

        expect(session.luckDelta).toBeNull();
        expect(session.counterfactuals).toEqual([]);
    });

    test("adds up luck, and each hypothesis on its own line, biggest first", () => {
        const cf = (offGuard, frightened) => ({
            offGuard: { key: "offGuard", label: "if off-guard", damageGain: offGuard },
            frightened1: { key: "frightened1", label: "if frightened 1", damageGain: frightened },
        });
        const session = summarizeSession({
            1: [entry({ totalLuckDelta: 4, counterfactualTotals: cf(3, 1) })],
            2: [entry({ totalLuckDelta: -6, counterfactualTotals: cf(2, 1) })],
        });

        expect(session.luckDelta).toBe(-2);
        expect(session.counterfactuals).toEqual([
            { key: "offGuard", label: "if off-guard", damageGain: 5 },
            { key: "frightened1", label: "if frightened 1", damageGain: 2 },
        ]);
    });

    test("reads a recap saved before hypotheses had keys as the off-guard one", () => {
        const session = summarizeSession({ 1: [entry({ totalOffGuardGain: 5 })] });
        expect(session.counterfactuals).toEqual([{ key: "offGuard", label: "if off-guard", damageGain: 5 }]);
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
