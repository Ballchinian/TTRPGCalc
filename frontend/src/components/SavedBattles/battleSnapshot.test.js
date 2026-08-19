import { describe, test, expect } from "vitest";
import { migrateSnapshot, summarizeRecap, compareSettings, compareLevels, SNAPSHOT_VERSION } from "./battleSnapshot";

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

describe("compareSettings", () => {
    const avg = { diceMode: "avg", ignoreHP: false, capOverkill: false, autoDecrementConditions: true, autoActions: true, autoMAP: true };

    test("reports nothing when the settings match", () => {
        expect(compareSettings(avg, { ...avg })).toEqual([]);
    });

    test("flags a dice mode difference as invalidating the comparison", () => {
        const diffs = compareSettings(avg, { ...avg, diceMode: "luck" });
        expect(diffs).toHaveLength(1);
        expect(diffs[0]).toMatchObject({ key: "diceMode", kind: "units", a: "Average", b: "Lucky rolls" });
    });

    test("treats automation differences as conduct, not as invalidating", () => {
        const diffs = compareSettings(avg, { ...avg, autoMAP: false });
        expect(diffs).toHaveLength(1);
        expect(diffs[0].kind).toBe("conduct");
    });

    test("sorts the differences that invalidate the comparison first", () => {
        const diffs = compareSettings(avg, { ...avg, autoMAP: false, capOverkill: true });
        expect(diffs.map(d => d.kind)).toEqual(["units", "conduct"]);
    });

    test("a missing settings object still compares against a populated one", () => {
        expect(compareSettings(undefined, avg).length).toBeGreaterThan(0);
    });
});

describe("summarizeRecap dice modes", () => {
    const entry = (diceMode, totalDamage = 10) => ({ actorName: "Ezren", totalDamage, diceMode });

    test("records the single mode a battle was resolved under", () => {
        const s = summarizeRecap({ 1: [entry("avg"), entry("avg")] });
        expect(s.byDiceMode).toEqual({ avg: 2 });
    });

    test("catches a battle that switched mode part-way through", () => {
        const s = summarizeRecap({ 1: [entry("avg")], 2: [entry("luck"), entry("luck")] });
        expect(s.byDiceMode).toEqual({ avg: 1, luck: 2 });
        expect(Object.keys(s.byDiceMode)).toHaveLength(2);
    });

    test("groups entries saved before the mode was stamped rather than dropping them", () => {
        const s = summarizeRecap({ 1: [{ actorName: "Ezren", totalDamage: 5 }] });
        expect(s.byDiceMode).toEqual({ unrecorded: 1 });
        expect(s.totalDamage).toBe(5);
    });
});

describe("compareLevels", () => {
    const party = (...levels) => levels.map((level, i) => ({ name: `c${i}`, level }));

    test("says nothing when both sides are at the same level", () => {
        const p = { heroes: party(5, 5), foes: party(6) };
        expect(compareLevels(p, p)).toEqual([]);
    });

    test("ignores a gap inside the tolerance", () => {
        expect(compareLevels({ heroes: party(5) }, { heroes: party(6) })).toEqual([]);
    });

    test("flags a party several levels apart", () => {
        const gaps = compareLevels({ heroes: party(4, 4) }, { heroes: party(8, 8) });
        expect(gaps).toHaveLength(1);
        expect(gaps[0]).toMatchObject({ side: "Heroes", a: 4, b: 8, gap: 4 });
    });

    test("reports heroes and foes separately", () => {
        const gaps = compareLevels(
            { heroes: party(1), foes: party(1) },
            { heroes: party(10), foes: party(10) },
        );
        expect(gaps.map(g => g.side)).toEqual(["Heroes", "Foes"]);
    });

    test("treats a character saved without a level as level 1", () => {
        const gaps = compareLevels({ heroes: [{ name: "old" }] }, { heroes: party(9) });
        expect(gaps[0]).toMatchObject({ a: 1, b: 9 });
    });

    test("skips a side that one of the battles does not have", () => {
        expect(compareLevels({ heroes: party(1), foes: [] }, { heroes: party(1), foes: party(20) })).toEqual([]);
    });
});

describe("summarizeRecap damage prevented", () => {
    const entry = (prevented, weakness = 0) => ({
        actorName: "Ezren",
        totalDamage: 10,
        totalDamagePrevented: prevented,
        totalDamageAddedByWeakness: weakness,
    });

    test("totals each way damage was kept off, and their sum", () => {
        const s = summarizeRecap({
            1: [entry({ resistance: 5, immunity: 0, tempHP: 3, debuffs: 2 })],
            2: [entry({ resistance: 1, immunity: 12, tempHP: 0, debuffs: 0 }, 4)],
        });
        expect(s.preventedByResistance).toBe(6);
        expect(s.preventedByImmunity).toBe(12);
        expect(s.preventedByTempHP).toBe(3);
        expect(s.preventedByDebuffs).toBe(2);
        expect(s.damagePrevented).toBe(23);
        expect(s.addedByWeakness).toBe(4);
    });

    test("keeps prevented damage out of the damage dealt total", () => {
        const s = summarizeRecap({ 1: [entry({ resistance: 100, immunity: 0, tempHP: 0, debuffs: 0 })] });
        expect(s.totalDamage).toBe(10);
        expect(s.damagePrevented).toBe(100);
    });

    test("reads a recap saved before prevention was tracked as zero rather than NaN", () => {
        const s = summarizeRecap({ 1: [{ actorName: "Ezren", totalDamage: 7 }] });
        expect(s.damagePrevented).toBe(0);
        expect(s.addedByWeakness).toBe(0);
    });
});

describe("summarizeRecap totals", () => {
    const parties = {
        heroes: [{ name: "Ezren", level: 5 }, { name: "Valeros", level: 5 }],
        foes: [{ name: "Goblin", level: 3 }],
    };
    const entry = (actorName, overrides = {}) => ({ actorName, totalDamage: 10, ...overrides });

    test("counts rounds and actions separately", () => {
        const s = summarizeRecap({ 1: [entry("Ezren"), entry("Valeros")], 2: [entry("Ezren")] });
        expect(s.rounds).toBe(2);
        expect(s.actions).toBe(3);
        expect(s.totalDamage).toBe(30);
    });

    test("splits damage by the side the actor was on", () => {
        const s = summarizeRecap({ 1: [entry("Ezren"), entry("Goblin", { totalDamage: 4 })] }, parties);
        expect(s.heroDamage).toBe(10);
        expect(s.foeDamage).toBe(4);
        expect(s.totalDamage).toBe(14);
    });

    test("leaves an actor the parties do not name out of the side split", () => {
        //Their damage is still real, so it stays in the total rather than vanishing
        const s = summarizeRecap({ 1: [entry("Someone Else")] }, parties);
        expect(s.totalDamage).toBe(10);
        expect(s.heroDamage).toBe(0);
        expect(s.foeDamage).toBe(0);
    });

    test("keeps no side split at all when the parties were not supplied", () => {
        const s = summarizeRecap({ 1: [entry("Ezren")] });
        expect(s.totalDamage).toBe(10);
        expect(s.heroDamage).toBe(0);
    });

    test("totals each actor's damage across the whole fight", () => {
        const s = summarizeRecap({
            1: [entry("Ezren", { totalDamage: 12 }), entry("Valeros", { totalDamage: 8 })],
            2: [entry("Ezren", { totalDamage: 5 })],
        }, parties);
        expect(s.byActor).toEqual({ Ezren: 17, Valeros: 8 });
    });

    test("totals each condition's contribution across the whole fight", () => {
        const s = summarizeRecap({
            1: [entry("Ezren", { conditionBreakdown: { frightened: 6, "off-guard": 3 } })],
            2: [entry("Ezren", { conditionBreakdown: { frightened: 4 } })],
        });
        expect(s.byCondition).toEqual({ frightened: 10, "off-guard": 3 });
        expect(s.conditionDamage).toBe(13);
    });

    test("counts a condition that cost the attacker damage as a negative contribution", () => {
        const s = summarizeRecap({ 1: [entry("Ezren", { conditionBreakdown: { clumsy: -5 } })] });
        expect(s.conditionDamage).toBe(-5);
        expect(s.byCondition.clumsy).toBe(-5);
    });

    test("tracks the off-guard hypothetical apart from real damage", () => {
        const s = summarizeRecap({ 1: [entry("Ezren", { totalOffGuardGain: 7 })] });
        expect(s.offGuardDamage).toBe(7);
        expect(s.totalDamage, "the hypothetical must not inflate what actually landed").toBe(10);
    });

    test("totals critical specialisation damage under either field name", () => {
        //Older entries stored it as damageGain, newer ones as damage
        const s = summarizeRecap({
            1: [entry("Ezren", { critSpecImpacts: [{ damage: 6 }, { damageGain: 4 }] })],
        });
        expect(s.critSpecDamage).toBe(10);
    });

    test("counts every target dropped over the fight", () => {
        const s = summarizeRecap({
            1: [entry("Ezren", { targets: [{ wasKilled: true }, { wasKilled: false }] })],
            2: [entry("Valeros", { targets: [{ wasKilled: true }] })],
        });
        expect(s.kills).toBe(2);
    });

    test("an empty recap totals to zero rather than to nothing", () => {
        const s = summarizeRecap({});
        expect(s.rounds).toBe(0);
        expect(s.actions).toBe(0);
        expect(s.totalDamage).toBe(0);
        expect(s.byActor).toEqual({});
        expect(s.byCondition).toEqual({});
    });
});
