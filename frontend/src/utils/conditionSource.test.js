import { describe, test, expect } from "vitest";
import { newConditionInstanceId, buildConditionSource, resolveConditionSource } from "./conditionSource";
import * as backend from "../../../backend/utility/conditionSource.js";

/*
    The provenance stamp every applied condition carries. Attribution keys on the instance id rather
    than the condition name, so two casters both landing frightened stay separable, and a
    reapplication has to decide which of them the standing value belongs to.

    Mirrored on the backend; the last block checks the two still decide the same way.
*/

const provenance = {
    actor: { id: "a1", name: "Ezren", side: "hero" },
    round: 2,
    actionName: "Fear",
};

describe("newConditionInstanceId", () => {
    test("starts with the condition it belongs to", () => {
        expect(newConditionInstanceId("frightened").startsWith("frightened-")).toBe(true);
    });

    test("never repeats, even for the same condition in the same moment", () => {
        const ids = new Set(Array.from({ length: 500 }, () => newConditionInstanceId("frightened")));
        expect(ids.size).toBe(500);
    });
});

describe("buildConditionSource", () => {
    test("records the applier, the round and the action", () => {
        const source = buildConditionSource("frightened", provenance);
        expect(source.appliedBy).toEqual({ id: "a1", name: "Ezren", side: "hero" });
        expect(source.appliedRound).toBe(2);
        expect(source.appliedByAction).toBe("Fear");
        expect(source.instanceId).toBeTruthy();
    });

    test("a hand-applied condition still gets an id, with nothing else recorded", () => {
        const source = buildConditionSource("frightened");
        expect(source.instanceId).toBeTruthy();
        expect(source.appliedBy).toBeNull();
        expect(source.appliedRound).toBeNull();
        expect(source.appliedByAction).toBeNull();
        expect(source.origin).toBe("unrecorded");
    });

    test("names what caused it when no combatant did", () => {
        //Flanking credits nobody, but the recap has to keep it apart from an unexplained application
        expect(buildConditionSource("off-guard", { round: 2, origin: "flanking" }).origin).toBe("flanking");
    });

    test("an applier outranks a stated origin: someone did it, so they are credited", () => {
        expect(buildConditionSource("frightened", { ...provenance, origin: "flanking" }).origin).toBe("actor");
    });

    test("keeps only the three fields of the applier, not the whole combatant", () => {
        const fat = { actor: { id: "a1", name: "Ezren", side: "hero", stats: { currentHealth: 40 }, effects: [] } };
        expect(Object.keys(buildConditionSource("frightened", fat).appliedBy).sort()).toEqual(["id", "name", "side"]);
    });
});

describe("resolveConditionSource", () => {
    const standing = (value, name = "Lem") => ({
        value,
        source: { instanceId: "first", appliedBy: { id: "a2", name, side: "hero" }, appliedRound: 1, appliedByAction: "Bon Mot" },
    });

    test("a first application gets a source of its own", () => {
        expect(resolveConditionSource(null, 2, "frightened", provenance).appliedBy.name).toBe("Ezren");
    });

    test("a higher value hands the instance to whoever raised it", () => {
        //Their value is the one now doing the work, so the damage it enables is theirs
        const source = resolveConditionSource(standing(1), 3, "frightened", provenance);
        expect(source.appliedBy.name).toBe("Ezren");
        expect(source.instanceId).not.toBe("first");
    });

    test("an equal value leaves the instance alone", () => {
        expect(resolveConditionSource(standing(2), 2, "frightened", provenance).instanceId).toBe("first");
    });

    test("a lower value only refreshes the duration, so credit does not move", () => {
        const source = resolveConditionSource(standing(3), 1, "frightened", provenance);
        expect(source.instanceId).toBe("first");
        expect(source.appliedBy.name).toBe("Lem");
    });

    test("an existing condition with no source recorded is given one", () => {
        //Conditions applied before provenance existed still have to attribute from here on
        const source = resolveConditionSource({ value: 3 }, 1, "frightened", provenance);
        expect(source.instanceId).toBeTruthy();
        expect(source.appliedBy.name).toBe("Ezren");
    });

    test("an existing condition with no value is treated as zero, so any application takes it", () => {
        expect(resolveConditionSource({ source: { instanceId: "first" } }, 1, "frightened", provenance).instanceId).not.toBe("first");
    });
});

describe("parity with the backend copy", () => {
    test("both build the same shape of source", () => {
        const mine = buildConditionSource("frightened", provenance);
        const theirs = backend.buildConditionSource("frightened", provenance);
        expect(Object.keys(mine).sort()).toEqual(Object.keys(theirs).sort());
        expect(mine.appliedBy).toEqual(theirs.appliedBy);
        expect(mine.appliedRound).toBe(theirs.appliedRound);
        expect(mine.appliedByAction).toBe(theirs.appliedByAction);
    });

    test("both keep or replace the standing source on the same reapplications", () => {
        const existing = () => ({ value: 2, source: { instanceId: "first", appliedBy: null, appliedRound: 1, appliedByAction: "Fear" } });
        [0, 1, 2, 3, 5].forEach(newLevel => {
            const keptMine = resolveConditionSource(existing(), newLevel, "frightened", provenance).instanceId === "first";
            const keptTheirs = backend.resolveConditionSource(existing(), newLevel, "frightened", provenance).instanceId === "first";
            expect(keptMine, `level ${newLevel} against a standing 2`).toBe(keptTheirs);
        });
    });
});
