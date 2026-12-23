import { describe, test, expect, beforeEach } from "vitest";
import { applyEffectsToChar } from "./applyPendingAction";
import { useGameDataStore } from "../store/gameDataStore";

/*
    Choose mode resolves on this side of the wire, so this function is a second implementation of
    rules the backend also owns: temporary HP absorbing first, the condition hierarchy, persistent
    damage not stacking, and the provenance stamp every applied condition carries. It has to agree
    with backend/modules/resolveActionHelper/actionResolution.js, and these tests state the same
    rules in the same terms so a drift between the two shows up as a failure here.
*/

const character = (overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    effects: [],
    offGuardSources: [],
    immunities: [],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    ...overrides,
});

const actionContext = {
    actorId: "a1",
    actorName: "Ezren",
    actorSide: "hero",
    round: 2,
    actionName: "Fear",
};

const apply = (char, effects, ctx = actionContext, ignoreHP = false) => applyEffectsToChar(char, effects, ctx, ignoreHP);
const effectNames = char => char.effects.map(e => e.slug);
const find = (char, slug) => char.effects.find(e => e.slug === slug);

//The conditions the backend reports as granting off-guard
beforeEach(() => useGameDataStore.setState({ offGuardActions: ["prone", "grabbed", "restrained"] }));

describe("damage and healing", () => {
    test("takes the resolved damage off health", () => {
        const out = apply(character(), [{ type: "damage", resolvedValue: 12 }]);
        expect(out.stats.currentHealth).toBe(28);
    });

    test("spends temporary HP before health, exactly as the backend does", () => {
        const shielded = character({ stats: { currentHealth: 40, maxHealth: 40, tempHP: 5 } });
        const out = apply(shielded, [{ type: "damage", resolvedValue: 12 }]);
        expect(out.stats.tempHP).toBe(0);
        expect(out.stats.currentHealth).toBe(33);
    });

    test("floors health at zero", () => {
        const dying = character({ stats: { currentHealth: 4, maxHealth: 40, tempHP: 0 } });
        expect(apply(dying, [{ type: "damage", resolvedValue: 30 }]).stats.currentHealth).toBe(0);
    });

    test("heals up to the maximum and no further", () => {
        const hurt = character({ stats: { currentHealth: 30, maxHealth: 40, tempHP: 0 } });
        expect(apply(hurt, [{ type: "healing", resolvedValue: 5 }]).stats.currentHealth).toBe(35);
        expect(apply(hurt, [{ type: "healing", resolvedValue: 50 }]).stats.currentHealth).toBe(40);
    });

    test("leaves health alone entirely when the battle is set to ignore it", () => {
        const out = apply(character(), [{ type: "damage", resolvedValue: 12 }, { type: "healing", resolvedValue: 5 }], actionContext, true);
        expect(out.stats.currentHealth).toBe(40);
    });

    test("persistent damage costs nothing on application", () => {
        const out = apply(character(), [{ type: "damage", category: "persistent", resolvedValue: 0 }]);
        expect(out.stats.currentHealth).toBe(40);
    });

    test("granted temporary HP keeps the larger pool rather than adding to it", () => {
        const shielded = character({ stats: { currentHealth: 40, maxHealth: 40, tempHP: 8 } });
        expect(apply(shielded, [{ type: "tempHP", value: 5 }]).stats.tempHP).toBe(8);
        expect(apply(shielded, [{ type: "tempHP", value: 12 }]).stats.tempHP).toBe(12);
    });

    test("does not mutate the character it was given", () => {
        const original = character();
        apply(original, [{ type: "damage", resolvedValue: 12 }, { type: "addCondition", condition: "frightened", adjustBy: 2 }]);
        expect(original.stats.currentHealth).toBe(40);
        expect(original.effects).toEqual([]);
    });
});

describe("applying a condition", () => {
    test("adds it with its level and records who applied it", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "frightened", adjustBy: 2 }]);
        const frightened = find(out, "frightened");
        expect(frightened.value).toBe(2);
        expect(frightened.source.appliedBy).toEqual({ id: "a1", name: "Ezren", side: "hero" });
        expect(frightened.source.appliedRound).toBe(2);
        expect(frightened.source.appliedByAction).toBe("Fear");
        expect(frightened.source.instanceId).toBeTruthy();
    });

    test("keeps the higher level when reapplied", () => {
        const scared = character({ effects: [{ slug: "frightened", value: 3, duration: { type: "decrement" }, source: { instanceId: "first" } }] });
        const out = apply(scared, [{ type: "addCondition", condition: "frightened", adjustBy: 1 }]);
        expect(find(out, "frightened").value).toBe(3);
    });

    test("a weaker reapplication leaves the credit with whoever set the standing value", () => {
        const scared = character({ effects: [{ slug: "frightened", value: 3, duration: { type: "decrement" }, source: { instanceId: "first", appliedBy: { id: "a2", name: "Lem", side: "hero" } } }] });
        const out = apply(scared, [{ type: "addCondition", condition: "frightened", adjustBy: 1 }]);
        expect(find(out, "frightened").source.instanceId).toBe("first");
        expect(find(out, "frightened").source.appliedBy.name).toBe("Lem");
    });

    test("a stronger reapplication hands the instance to the new applier", () => {
        const scared = character({ effects: [{ slug: "frightened", value: 1, duration: { type: "decrement" }, source: { instanceId: "first", appliedBy: { id: "a2", name: "Lem", side: "hero" } } }] });
        const out = apply(scared, [{ type: "addCondition", condition: "frightened", adjustBy: 3 }]);
        expect(find(out, "frightened").value).toBe(3);
        expect(find(out, "frightened").source.appliedBy.name).toBe("Ezren");
        expect(find(out, "frightened").source.instanceId).not.toBe("first");
    });

    test("removes it again on a remove effect", () => {
        const scared = character({ effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" } }] });
        expect(effectNames(apply(scared, [{ type: "removeCondition", condition: "frightened" }]))).toEqual([]);
    });
});

describe("the condition hierarchy", () => {
    test("a more severe condition removes the ones it covers", () => {
        const grabbed = character({ effects: [{ slug: "grabbed", value: 1, duration: { type: "manual" } }] });
        const out = apply(grabbed, [{ type: "addCondition", condition: "restrained", adjustBy: 1 }]);
        expect(effectNames(out)).toContain("restrained");
        expect(effectNames(out)).not.toContain("grabbed");
    });

    test("a condition already covered by a more severe one is not added", () => {
        const restrained = character({ effects: [{ slug: "restrained", value: 1, duration: { type: "manual" } }] });
        const out = apply(restrained, [{ type: "addCondition", condition: "grabbed", adjustBy: 1 }]);
        expect(effectNames(out)).not.toContain("grabbed");
        expect(effectNames(out)).toContain("restrained");
    });

    test("immobilized is covered by grabbed as well", () => {
        const grabbed = character({ effects: [{ slug: "grabbed", value: 1, duration: { type: "manual" } }] });
        const out = apply(grabbed, [{ type: "addCondition", condition: "immobilized", adjustBy: 1 }]);
        expect(effectNames(out)).not.toContain("immobilized");
    });
});

describe("off-guard follows the conditions that grant it", () => {
    test("a condition granting off-guard brings it along and records itself as the source", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "prone", adjustBy: 1 }]);
        expect(effectNames(out)).toContain("off-guard");
        expect(out.offGuardSources).toEqual(["prone"]);
    });

    test("off-guard inherits the applier of the condition feeding it", () => {
        //Otherwise a knock-down would look self-applied and the damage it enabled would go unattributed
        const out = apply(character(), [{ type: "addCondition", condition: "prone", adjustBy: 1 }]);
        const offGuard = find(out, "off-guard");
        expect(offGuard.source.appliedBy).toEqual({ id: "a1", name: "Ezren", side: "hero" });
        expect(offGuard.source.viaCondition).toBe("prone");
        expect(offGuard.source.instanceId).not.toBe(find(out, "prone").source.instanceId);
    });

    test("removing the last source clears off-guard", () => {
        const proned = apply(character(), [{ type: "addCondition", condition: "prone", adjustBy: 1 }]);
        const stood = apply(proned, [{ type: "removeCondition", condition: "prone" }]);
        expect(effectNames(stood)).not.toContain("off-guard");
        expect(stood.offGuardSources).toEqual([]);
    });

    test("off-guard stays while another source is still there", () => {
        let out = apply(character(), [{ type: "addCondition", condition: "prone", adjustBy: 1 }]);
        out = apply(out, [{ type: "addCondition", condition: "grabbed", adjustBy: 1 }]);
        expect(out.offGuardSources).toEqual(["prone", "grabbed"]);
        out = apply(out, [{ type: "removeCondition", condition: "prone" }]);
        expect(out.offGuardSources).toEqual(["grabbed"]);
        expect(effectNames(out)).toContain("off-guard");
    });

    test("a condition that does not grant off-guard does not bring it", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "frightened", adjustBy: 2 }]);
        expect(effectNames(out)).not.toContain("off-guard");
    });
});

describe("persistent damage conditions", () => {
    const persist = (adjustBy, damageType = "fire") => ({
        type: "addCondition",
        condition: `persistent ${damageType}`,
        adjustBy,
        damageType,
        duration: { type: "flatCheck", dc: 15 },
    });

    test("is stored with its damage type and recovery check", () => {
        const out = apply(character(), [persist(6)]);
        const burning = find(out, "persistent fire");
        expect(burning.value).toBe(6);
        expect(burning.damageType).toBe("fire");
        expect(burning.duration).toEqual({ type: "flatCheck", dc: 15 });
        expect(burning.source.appliedBy.name).toBe("Ezren");
    });

    test("the same damage type does not stack, the larger amount stays", () => {
        const burning = character({ effects: [{ slug: "persistent fire", value: 8, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }] });
        const out = apply(burning, [persist(3)]);
        expect(out.effects.filter(e => e.slug === "persistent fire")).toHaveLength(1);
        expect(find(out, "persistent fire").value).toBe(8);
    });

    test("a larger amount of the same type replaces the smaller one", () => {
        const burning = character({ effects: [{ slug: "persistent fire", value: 3, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }] });
        expect(find(apply(burning, [persist(9)]), "persistent fire").value).toBe(9);
    });

    test("different damage types are tracked separately", () => {
        let out = apply(character(), [persist(4)]);
        out = apply(out, [persist(3, "bleed")]);
        expect(effectNames(out).sort()).toEqual(["persistent bleed", "persistent fire"]);
    });

    test("a target immune to the damage type never catches it", () => {
        const immune = character({ immunities: ["fire"] });
        expect(effectNames(apply(immune, [persist(6)]))).toEqual([]);
    });
});

describe("durations that need the round and the actor filling in", () => {
    test("an end-of-next-turn condition records whose turn it waits for", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "fleeing", adjustBy: 1, duration: { type: "endOfNextTurn" } }]);
        expect(find(out, "fleeing").duration).toEqual({
            type: "endOfNextTurn",
            actorId: "a1",
            actorName: "Ezren",
            appliedRound: 2,
        });
    });

    test("a start-of-turn condition records the round it was applied in", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "frightened", adjustBy: 2, duration: { type: "startOfTargetTurn" } }]);
        expect(find(out, "frightened").duration).toEqual({ type: "startOfTargetTurn", appliedRound: 2 });
    });

    test("an already-stamped duration is left as it is", () => {
        const stamped = { type: "endOfNextTurn", actorId: "someone-else", actorName: "Lem", appliedRound: 1 };
        const out = apply(character(), [{ type: "addCondition", condition: "fleeing", adjustBy: 1, duration: stamped }]);
        expect(find(out, "fleeing").duration).toEqual(stamped);
    });

    test("a condition with no duration of its own is held until removed by hand", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "frightened", adjustBy: 2 }]);
        expect(find(out, "frightened").duration).toEqual({ type: "manual" });
    });

    test("applied outside a turn, a condition still gets an instance id but no applier", () => {
        const out = apply(character(), [{ type: "addCondition", condition: "frightened", adjustBy: 2 }], null);
        const frightened = find(out, "frightened");
        expect(frightened.source.instanceId).toBeTruthy();
        expect(frightened.source.appliedBy).toBeNull();
        expect(frightened.source.appliedRound).toBeNull();
    });
});
