import { describe, test, expect } from "vitest";
import { migrateSnapshot, SNAPSHOT_VERSION } from "./battleSnapshot";

const v1Snapshot = (recap = {}) => ({
    battle: { parties: { heroes: [], foes: [] }, settings: { diceMode: "avg" }, round: 3 },
    recap,
});

describe("migrateSnapshot", () => {
    test("refuses anything that is not a battle snapshot", () => {
        [null, undefined, 42, {}, { recap: {} }].forEach(bad => {
            expect(migrateSnapshot(bad).ok).toBe(false);
        });
    });

    test("refuses a snapshot saved by a newer app than this one", () => {
        const result = migrateSnapshot({ ...v1Snapshot(), schemaVersion: SNAPSHOT_VERSION + 1 });
        expect(result.ok).toBe(false);
        expect(result.reason).toMatch(/newer version/i);
    });

    test("reads an unversioned snapshot as version 1", () => {
        const result = migrateSnapshot(v1Snapshot());
        expect(result.ok).toBe(true);
        expect(result.fromVersion).toBe(1);
    });

    test("brings a version 1 recap up to the current shape and flags the missing attribution", () => {
        const result = migrateSnapshot(v1Snapshot({
            1: [{ actorName: "Ezren", totalDamage: 12, conditionBreakdown: { frightened: 4 } }],
        }));
        expect(result.ok).toBe(true);
        expect(result.data.schemaVersion).toBe(2);
        expect(result.data.recap[1][0].conditionInstances).toEqual({});
        //Existing figures must survive the migration untouched
        expect(result.data.recap[1][0].totalDamage).toBe(12);
        expect(result.data.recap[1][0].conditionBreakdown).toEqual({ frightened: 4 });
        expect(result.notes).toHaveLength(1);
    });

    test("leaves a current-version snapshot alone and reports nothing to warn about", () => {
        const current = {
            ...v1Snapshot({ 1: [{ actorName: "Ezren", conditionInstances: { "frightened-1": { damageGain: 9 } } }] }),
            schemaVersion: SNAPSHOT_VERSION,
        };
        const result = migrateSnapshot(current);
        expect(result.ok).toBe(true);
        expect(result.fromVersion).toBe(SNAPSHOT_VERSION);
        expect(result.notes).toHaveLength(0);
        expect(result.data.recap[1][0].conditionInstances).toEqual({ "frightened-1": { damageGain: 9 } });
    });

    test("does not mutate the snapshot it was given", () => {
        const original = v1Snapshot({ 1: [{ actorName: "Ezren" }] });
        migrateSnapshot(original);
        expect(original.schemaVersion).toBeUndefined();
        expect(original.recap[1][0].conditionInstances).toBeUndefined();
    });
});
