import { describe, test, expect } from "vitest";
import { traceCondition, conditionInstanceList, instanceKeyOf } from "./recapConditions";

/*
    "What did that Fear three rounds ago actually do." Two castings of one spell have to stay apart,
    and the trace must not claim a duration: nothing records a condition being removed.
*/

const impact = (overrides = {}) => ({
    conditionName: "frightened",
    instanceId: "f-1",
    appliedBy: { id: "ezren", name: "Ezren", side: "hero" },
    appliedRound: 1,
    appliedByAction: "Fear",
    onName: "Goblin",
    damageGain: 0,
    ...overrides,
});

const entry = (overrides = {}) => ({
    actorId: "valeros",
    actorName: "Valeros",
    actionName: "Strike",
    targets: [],
    conditionsApplied: [],
    ...overrides,
});

const hitting = (name, impacts) => ({ name, perConditionImpacts: impacts });

const history = {
    1: [entry({
        actorId: "ezren", actorName: "Ezren", actionName: "Fear",
        conditionsApplied: [{ targetName: "Goblin", conditionName: "frightened", level: 2, instanceId: "f-1", appliedBy: { id: "ezren", name: "Ezren", side: "hero" }, appliedRound: 1, appliedByAction: "Fear" }],
    })],
    2: [entry({ targets: [hitting("Goblin", [impact({ damageGain: 6 })])] })],
    3: [
        entry({ targets: [hitting("Goblin", [impact({ damageGain: 4 })])] }),
        entry({ actorId: "gob", actorName: "Goblin", actionName: "Bite", targets: [hitting("Valeros", [impact({ damageGain: -5 })])] }),
    ],
};

describe("traceCondition", () => {
    test("reports where it came from", () => {
        const trace = traceCondition(history, "f-1");

        expect(trace.conditionName).toBe("frightened");
        expect(trace.level).toBe(2);
        expect(trace.appliedBy.name).toBe("Ezren");
        expect(trace.appliedRound).toBe(1);
        expect(trace.appliedByAction).toBe("Fear");
        expect(trace.onName).toBe("Goblin");
    });

    test("lists every action it modified, in order, with a running total", () => {
        const trace = traceCondition(history, "f-1");

        expect(trace.timeline.map(e => [e.round, e.actionName, e.damageGain, e.runningTotal]))
            .toEqual([[2, "Strike", 6, 6], [3, "Strike", 4, 10], [3, "Bite", -5, 5]]);
    });

    test("splits what it added from what it took off the board", () => {
        const trace = traceCondition(history, "f-1");

        expect(trace.worth).toBe(10);
        expect(trace.prevented).toBe(5);
        expect(trace.net).toBe(5);
    });

    test("reports the rounds it changed a result in, not a duration", () => {
        const trace = traceCondition(history, "f-1");

        expect(trace.roundsChanged).toEqual([2, 3]);
        expect(trace.lastActiveRound).toBe(3);
    });

    test("keeps a second casting of the same condition separate", () => {
        const twice = {
            1: [entry({ targets: [hitting("Goblin", [impact({ instanceId: "f-1", damageGain: 6 })])] })],
            2: [entry({ targets: [hitting("Orc", [impact({ instanceId: "f-2", onName: "Orc", appliedRound: 2, damageGain: 9 })])] })],
        };

        expect(traceCondition(twice, "f-1").net).toBe(6);
        expect(traceCondition(twice, "f-2").net).toBe(9);
        expect(traceCondition(twice, "f-2").onName).toBe("Orc");
    });

    test("traces a condition that was applied and never mattered", () => {
        const trace = traceCondition({ 1: history[1] }, "f-1");

        expect(trace.timeline).toEqual([]);
        expect(trace.net).toBe(0);
        expect(trace.roundsChanged).toEqual([]);
    });

    test("marks a sourceless condition as pooled", () => {
        const pooled = { 1: [entry({ targets: [hitting("Goblin", [impact({ instanceId: null, appliedBy: null, damageGain: 3 })])] })] };

        expect(traceCondition(pooled, "unattributed:frightened").pooled).toBe(true);
    });

    test("has nothing for an unknown or missing key", () => {
        expect(traceCondition(history, "nope")).toBeNull();
        expect(traceCondition(history, null)).toBeNull();
    });
});

describe("conditionInstanceList", () => {
    test("lists each application once, worth first", () => {
        const list = conditionInstanceList(history);

        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ key: "f-1", conditionName: "frightened", level: 2, worth: 10, prevented: 5 });
    });

    test("includes an application that never moved a roll", () => {
        expect(conditionInstanceList({ 1: history[1] })[0]).toMatchObject({ key: "f-1", worth: 0, prevented: 0 });
    });
});

describe("instanceKeyOf", () => {
    test("uses the instance id when there is one", () => {
        expect(instanceKeyOf(impact())).toBe("f-1");
    });

    test("falls back to the name so a legacy impact still keys somewhere", () => {
        expect(instanceKeyOf(impact({ instanceId: null }))).toBe("unattributed:frightened");
    });
});
