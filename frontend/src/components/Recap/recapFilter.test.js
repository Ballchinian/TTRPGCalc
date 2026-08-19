import { describe, test, expect } from "vitest";
import { filterRecap, filterOptions, isFiltering, countActions, NO_FILTER } from "./recapFilter";

/*
    A filter that leaves the entry totals alone would show one target's rows under the whole action's
    damage, which is the one way a filter can lie about a number rather than just hide it.
*/

const target = (name, overrides = {}) => ({
    name,
    damageTaken: 0,
    healingReceived: 0,
    conditionImpacts: [],
    counterfactualImpacts: [],
    perConditionImpacts: [],
    augmentImpacts: [],
    ...overrides,
});

const entry = (overrides = {}) => ({
    actorId: "a1",
    actorName: "Ezren",
    actorSide: "hero",
    actionName: "Fireball",
    targets: [target("Goblin")],
    totalDamage: 0,
    totalLuckDelta: null,
    totalOffGuardGain: null,
    conditionBreakdown: {},
    conditionsApplied: [],
    ...overrides,
});

const aoe = entry({
    actionName: "Fireball",
    targets: [
        target("Goblin", { damageTaken: 10, perConditionImpacts: [{ conditionName: "frightened", damageGain: 3, instanceId: "f1" }] }),
        target("Orc", { damageTaken: 25 }),
    ],
    totalDamage: 35,
    conditionBreakdown: { frightened: 3 },
    conditionsApplied: [{ targetName: "Goblin", conditionName: "frightened", level: 1 }],
});

const strike = entry({ actorId: "a2", actorName: "Valeros", actionName: "Strike", targets: [target("Orc", { damageTaken: 8 })], totalDamage: 8 });

const history = { 1: [aoe], 2: [strike] };

describe("filterOptions", () => {
    test("offers only what the recap holds", () => {
        const options = filterOptions(history);

        expect(options.actors).toEqual([{ value: "a1", label: "Ezren" }, { value: "a2", label: "Valeros" }]);
        expect(options.targets).toEqual(["Goblin", "Orc"]);
        expect(options.actions).toEqual(["Fireball", "Strike"]);
        expect(options.conditions).toEqual(["frightened"]);
        expect(options.firstRound).toBe(1);
        expect(options.lastRound).toBe(2);
    });

    test("has nothing to offer for an empty recap", () => {
        expect(filterOptions({}).firstRound).toBeNull();
    });
});

describe("filterRecap", () => {
    test("hands back the same recap when nothing is set", () => {
        expect(filterRecap(history, NO_FILTER)).toBe(history);
    });

    test("keeps one actor's actions", () => {
        const out = filterRecap(history, { ...NO_FILTER, actor: "a2" });

        expect(Object.keys(out)).toEqual(["2"]);
        expect(out[2]).toHaveLength(1);
    });

    test("narrows an area action to the target asked about and restates its damage", () => {
        const out = filterRecap(history, { ...NO_FILTER, target: "Goblin" });

        expect(Object.keys(out)).toEqual(["1"]);
        expect(out[1][0].targets.map(t => t.name)).toEqual(["Goblin"]);
        expect(out[1][0].totalDamage).toBe(10);
        expect(out[1][0].conditionBreakdown).toEqual({ frightened: 3 });
    });

    test("drops the conditions applied to targets that were filtered out", () => {
        const out = filterRecap(history, { ...NO_FILTER, target: "Orc" });

        expect(out[1][0].totalDamage).toBe(25);
        expect(out[1][0].conditionsApplied).toEqual([]);
        expect(out[1][0].conditionBreakdown).toEqual({});
    });

    test("keeps whole entries for a condition filter", () => {
        const out = filterRecap(history, { ...NO_FILTER, condition: "frightened" });

        expect(out[1][0].targets).toHaveLength(2);
        expect(out[2]).toBeUndefined();
    });

    test("holds a round range at both ends", () => {
        expect(Object.keys(filterRecap(history, { ...NO_FILTER, roundFrom: "2" }))).toEqual(["2"]);
        expect(Object.keys(filterRecap(history, { ...NO_FILTER, roundTo: "1" }))).toEqual(["1"]);
        expect(filterRecap(history, { ...NO_FILTER, roundFrom: "3" })).toEqual({});
    });

    test("combines filters rather than picking one", () => {
        const out = filterRecap(history, { ...NO_FILTER, actor: "a1", target: "Orc", action: "Fireball" });

        expect(out[1][0].totalDamage).toBe(25);
    });

    test("leaves a round out entirely when nothing in it matches", () => {
        expect(filterRecap(history, { ...NO_FILTER, action: "Strike" })[1]).toBeUndefined();
    });
});

describe("isFiltering and countActions", () => {
    test("an untouched filter is not filtering", () => {
        expect(isFiltering(NO_FILTER)).toBe(false);
        expect(isFiltering({ ...NO_FILTER, roundFrom: "2" })).toBe(true);
    });

    test("counts actions across rounds", () => {
        expect(countActions(history)).toBe(2);
        expect(countActions({})).toBe(0);
    });
});
