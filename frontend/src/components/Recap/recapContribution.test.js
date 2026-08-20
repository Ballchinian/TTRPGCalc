import { describe, test, expect } from "vitest";
import { contributionByActor } from "./recapContribution";

/*
    The reading a caster comes here for: their own damage is usually the small half, and what their
    debuffs handed everyone else is the number that has never been on screen. Credit follows the
    condition instance, so two casters both applying frightened stay apart.
*/

const instance = (overrides = {}) => ({
    conditionName: "frightened",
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
    actorSide: "hero",
    actionName: "Strike",
    targets: [],
    totalDamage: 0,
    conditionInstances: {},
    conditionsApplied: [],
    ...overrides,
});

const find = (result, name) => result.actors.find(a => a.name === name);

describe("contributionByActor", () => {
    test("counts an actor's own damage and its actions", () => {
        const result = contributionByActor({ 1: [entry({ totalDamage: 12 }), entry({ totalDamage: 8 })] });

        expect(find(result, "Valeros").dealt).toBe(20);
        expect(find(result, "Valeros").actions).toBe(2);
    });

    test("credits the applier for damage someone else's action gained", () => {
        const result = contributionByActor({
            1: [entry({ totalDamage: 30, conditionInstances: { "f-1": instance({ damageGain: 7 }) } })],
        });

        expect(find(result, "Ezren").enabledOthers).toBe(7);
        expect(find(result, "Ezren").enabledSelf).toBe(0);
        expect(find(result, "Ezren").dealt).toBe(0);
        expect(find(result, "Valeros").dealt).toBe(30);
    });

    test("separates a gain on the applier's own action", () => {
        const result = contributionByActor({
            1: [entry({ actorId: "ezren", actorName: "Ezren", totalDamage: 10, conditionInstances: { "f-1": instance({ damageGain: 4 }) } })],
        });

        expect(find(result, "Ezren").enabledSelf).toBe(4);
        expect(find(result, "Ezren").enabledOthers).toBe(0);
    });

    test("reads a negative gain as damage prevented by whoever applied the condition", () => {
        const result = contributionByActor({
            1: [entry({ actorId: "gob", actorName: "Goblin", actorSide: "foe", totalDamage: 3, conditionInstances: { "f-1": instance({ damageGain: -9 }) } })],
        });

        expect(find(result, "Ezren").prevented).toBe(9);
        expect(find(result, "Ezren").enabledOthers).toBe(0);
    });

    test("keeps two applications of one condition as separate rows", () => {
        const result = contributionByActor({
            1: [entry({ conditionInstances: { "f-1": instance({ damageGain: 5, appliedRound: 1 }) } })],
            2: [entry({ conditionInstances: { "f-2": instance({ damageGain: 3, appliedRound: 2 }) } })],
        });

        const ezren = find(result, "Ezren");
        expect(ezren.conditions).toHaveLength(2);
        expect(ezren.enabledOthers).toBe(8);
    });

    test("adds one instance up across every action it touched", () => {
        const result = contributionByActor({
            1: [
                entry({ conditionInstances: { "f-1": instance({ damageGain: 5 }) } }),
                entry({ conditionInstances: { "f-1": instance({ damageGain: 6 }) } }),
            ],
        });

        expect(find(result, "Ezren").conditions).toHaveLength(1);
        expect(find(result, "Ezren").conditions[0].worth).toBe(11);
    });

    test("lists a condition that never moved a roll, at nil worth", () => {
        const result = contributionByActor({
            1: [entry({
                conditionsApplied: [{
                    targetName: "Goblin", conditionName: "slowed", level: 1, instanceId: "s-1",
                    appliedBy: { id: "ezren", name: "Ezren", side: "hero" }, appliedRound: 1, appliedByAction: "Slow",
                }],
            })],
        });

        const cond = find(result, "Ezren").conditions[0];
        expect(cond.conditionName).toBe("slowed");
        expect(cond.worth).toBe(0);
        expect(cond.onName).toBe("Goblin");
    });

    test("pools gains from conditions with no recorded source", () => {
        const result = contributionByActor({
            1: [entry({ conditionInstances: { "unattributed:frightened": instance({ appliedBy: null, damageGain: 4 }) } })],
            2: [entry({ conditionInstances: { "unattributed:slowed": instance({ appliedBy: null, conditionName: "slowed", damageGain: -6 }) } })],
        });

        expect(result.unattributed).toEqual([
            { key: "unrecorded", label: "No recorded source", enabled: 4, prevented: 6 },
        ]);
        expect(find(result, "Ezren")).toBeUndefined();
    });

    test("keeps a neutral source apart from a condition that never said where it came from", () => {
        //Flanking credits nobody, but it is a real answer and must not merge with an unstamped one
        const result = contributionByActor({
            1: [entry({ conditionInstances: {
                "og-1": instance({ appliedBy: null, conditionName: "off-guard", origin: "flanking", damageGain: 9 }),
                "fr-1": instance({ appliedBy: null, damageGain: 4 }),
            } })],
        });

        expect(result.unattributed).toEqual([
            { key: "flanking", label: "Flanking", enabled: 9, prevented: 0 },
            { key: "unrecorded", label: "No recorded source", enabled: 4, prevented: 0 },
        ]);
    });

    test("orders by what each combatant put on the board", () => {
        const result = contributionByActor({
            1: [
                entry({ actorId: "a", actorName: "Small", totalDamage: 5 }),
                entry({ actorId: "b", actorName: "Big", totalDamage: 40 }),
            ],
        });

        expect(result.actors.map(a => a.name)).toEqual(["Big", "Small"]);
    });

    test("has nothing to say about an empty recap", () => {
        expect(contributionByActor({})).toEqual({ actors: [], unattributed: [] });
    });
});
