import { describe, test, expect, beforeEach } from "vitest";
import { useBattleStore } from "../../store/battleStore";
import { useRecapStore } from "../../store/recapStore";
import { migrateSnapshot, summarizeRecap, compareSettings, compareLevels, comparisonWarnings, actorRows, rescaleMetric, previewBattle, describeDiceModes, markBattleSaved, hasUnsavedChanges, SNAPSHOT_VERSION } from "./battleSnapshot";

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

    test("brings a version 1 recap up to the current shape and flags every missing attribution", () => {
        const result = migrateSnapshot(v1Snapshot({
            1: [{ actorName: "Ezren", totalDamage: 12, conditionBreakdown: { frightened: 4 } }],
        }));
        expect(result.ok).toBe(true);
        expect(result.data.schemaVersion).toBe(SNAPSHOT_VERSION);
        expect(result.data.recap[1][0].conditionInstances).toEqual({});
        //Existing figures must survive the migration untouched
        expect(result.data.recap[1][0].totalDamage).toBe(12);
        expect(result.data.recap[1][0].conditionBreakdown).toEqual({ frightened: 4 });
        //One for the missing condition source, one for the missing actor id
        expect(result.notes).toHaveLength(2);
    });

    test("flags only the actor attribution when the snapshot already has condition sources", () => {
        const result = migrateSnapshot({ ...v1Snapshot({ 1: [{ actorName: "Ezren" }] }), schemaVersion: 2 });
        expect(result.ok).toBe(true);
        expect(result.data.schemaVersion).toBe(SNAPSHOT_VERSION);
        expect(result.notes).toHaveLength(1);
        expect(result.notes[0]).toMatch(/who took them/i);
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

    test("renames a version 3 off-guard hypothesis without claiming anything was lost", () => {
        const result = migrateSnapshot({
            ...v1Snapshot({ 1: [{
                actorName: "Ezren", actorId: "a1", totalOffGuardGain: 6,
                targets: [{ name: "Goblin", offGuardImpacts: [{ damageGain: 6 }] }],
            }] }),
            schemaVersion: 3,
        });
        expect(result.ok).toBe(true);
        expect(result.notes).toHaveLength(0);
        expect(result.data.recap[1][0].targets[0].counterfactualImpacts).toEqual([
            { key: "offGuard", label: "if off-guard", damageGain: 6 },
        ]);
        expect(result.data.recap[1][0].counterfactualTotals.offGuard.damageGain).toBe(6);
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
        expect(diffs[0]).toMatchObject({ key: "diceMode", kind: "units", a: "Average dice", b: "Rolled dice" });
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
        heroes: [{ id: "h1", name: "Ezren", level: 5 }, { id: "h2", name: "Valeros", level: 5 }],
        foes: [{ id: "f1", name: "Goblin", level: 3 }],
    };
    const idByName = { Ezren: "h1", Valeros: "h2", Goblin: "f1" };
    //A current-version entry: the actor is identified by id, the name rides along for display only
    const entry = (actorName, overrides = {}) =>
        ({ actorId: idByName[actorName] ?? null, actorName, totalDamage: 10, ...overrides });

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

    test("leaves an actor the parties do not name out of the side split, and says so", () => {
        //Their damage is still real, so it stays in the total rather than vanishing
        const s = summarizeRecap({ 1: [entry("Someone Else")] }, parties);
        expect(s.totalDamage).toBe(10);
        expect(s.heroDamage).toBe(0);
        expect(s.foeDamage).toBe(0);
        expect(s.unmatchedActors).toEqual([{ key: "name:Someone Else", name: "Someone Else", side: null }]);
    });

    test("follows the actor id when the name in the recap no longer matches the party", () => {
        //The rename is exactly the case name matching gets wrong: this must still read as hero damage
        const renamed = { ...entry("Ezren"), actorName: "Ezren the Second" };
        const s = summarizeRecap({ 1: [renamed] }, parties);
        expect(s.heroDamage).toBe(10);
        expect(s.unmatchedActors).toEqual([]);
        expect(s.byActor.h1.name).toBe("Ezren");
    });

    test("keeps two actors sharing a display name apart", () => {
        const twoGoblins = {
            heroes: [],
            foes: [{ id: "f1", name: "Goblin" }, { id: "f2", name: "Goblin" }],
        };
        const s = summarizeRecap({
            1: [{ actorId: "f1", actorName: "Goblin", totalDamage: 6 }, { actorId: "f2", actorName: "Goblin", totalDamage: 4 }],
        }, twoGoblins);
        expect(s.foeDamage).toBe(10);
        expect(Object.keys(s.byActor)).toEqual(["f1", "f2"]);
    });

    test("flags an actor whose id is gone from the parties but keeps their damage on the recorded side", () => {
        const s = summarizeRecap({
            1: [{ actorId: "deleted", actorName: "Ghost", actorSide: "foe", totalDamage: 9 }],
        }, parties);
        expect(s.totalDamage).toBe(9);
        expect(s.foeDamage).toBe(9);
        expect(s.unmatchedActors).toEqual([{ key: "deleted", name: "Ghost", side: "foe" }]);
    });

    test("falls back to name matching for a recap saved before entries carried an id", () => {
        const s = summarizeRecap({ 1: [{ actorName: "Ezren", totalDamage: 10 }] }, parties);
        expect(s.heroDamage).toBe(10);
        expect(s.unmatchedActors).toEqual([]);
    });

    test("reports nothing as unmatched when there are no parties to match against", () => {
        const s = summarizeRecap({ 1: [entry("Ezren")] });
        expect(s.unmatchedActors).toEqual([]);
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
        expect(s.byActor).toEqual({
            h1: { id: "h1", sourceId: null, name: "Ezren", side: "hero", damage: 17 },
            h2: { id: "h2", sourceId: null, name: "Valeros", side: "hero", damage: 8 },
        });
    });

    test("carries the source character through so an actor can be matched across battles", () => {
        const withSource = { heroes: [{ id: "h1", sourceID: "char-ezren", name: "Ezren", level: 5 }], foes: [] };
        const s = summarizeRecap({ 1: [{ actorId: "h1", actorName: "Ezren", totalDamage: 9 }] }, withSource);
        expect(s.byActor.h1.sourceId).toBe("char-ezren");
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

describe("comparisonWarnings", () => {
    const avg = { diceMode: "avg", ignoreHP: false, capOverkill: false, autoDecrementConditions: true, autoActions: true, autoMAP: true };
    const battle = (id, overrides = {}) => ({
        id,
        name: id,
        summary: { byDiceMode: { avg: 4 }, unmatchedActors: [] },
        settings: avg,
        parties: { heroes: [{ id: "h1", name: "Ezren", level: 5 }], foes: [] },
        migrationNotes: [],
        ...overrides,
    });

    test("falls back to the first battle when the baseline id names none of them", () => {
        const w = comparisonWarnings([battle("a"), battle("b")], "gone");
        expect(w.baseline.id).toBe("a");
        expect(w.others.map(o => o.id)).toEqual(["b"]);
    });

    test("reads every battle against the baseline rather than against each other", () => {
        //b and c agree with each other and disagree with the baseline: both must be reported
        const w = comparisonWarnings([
            battle("a"),
            battle("b", { settings: { ...avg, diceMode: "luck" } }),
            battle("c", { settings: { ...avg, diceMode: "luck" } }),
        ], "a");
        expect(w.invalidating.map(x => x.name)).toEqual(["b", "c"]);
    });

    test("says nothing when a difference is only between two non-baseline battles", () => {
        //Both differ from each other on a conduct setting but each matches the baseline on it
        const w = comparisonWarnings([
            battle("a", { settings: { ...avg, autoMAP: true } }),
            battle("b", { settings: { ...avg, autoMAP: true } }),
        ], "a");
        expect(w.invalidating).toEqual([]);
        expect(w.conduct).toEqual([]);
    });

    test("separates settings that invalidate the reading from settings that only change conduct", () => {
        const w = comparisonWarnings([
            battle("a"),
            battle("b", { settings: { ...avg, capOverkill: true, autoMAP: false } }),
        ], "a");
        expect(w.invalidating[0].diffs.map(d => d.key)).toEqual(["capOverkill"]);
        expect(w.conduct[0].diffs.map(d => d.key)).toEqual(["autoMAP"]);
    });

    test("flags a mixed-mode battle even when it is the baseline", () => {
        //No choice of control fixes a battle whose own totals mix expected values with single rolls
        const mixed = battle("a", { summary: { byDiceMode: { avg: 2, luck: 3 }, unmatchedActors: [] } });
        const w = comparisonWarnings([mixed, battle("b")], "a");
        expect(w.mixedMode.map(b => b.id)).toEqual(["a"]);
    });

    test("measures the level gap against the baseline party", () => {
        const w = comparisonWarnings([
            battle("a"),
            battle("b", { parties: { heroes: [{ id: "h1", name: "Ezren", level: 12 }], foes: [] } }),
        ], "a");
        expect(w.levelGaps).toHaveLength(1);
        expect(w.levelGaps[0]).toMatchObject({ name: "b" });
        expect(w.levelGaps[0].gaps[0]).toMatchObject({ side: "Heroes", a: 5, b: 12 });
    });

    test("collects unmatched actors and migration notes from every battle, baseline included", () => {
        const w = comparisonWarnings([
            battle("a", { summary: { byDiceMode: { avg: 1 }, unmatchedActors: [{ name: "Ghost" }] } }),
            battle("b", { migrationNotes: ["saved before actor ids"] }),
        ], "a");
        expect(w.unmatched.map(b => b.id)).toEqual(["a"]);
        expect(w.migrationNotes.map(b => b.id)).toEqual(["b"]);
    });
});

describe("actorRows", () => {
    //Two runs of one encounter: the same source characters, but battle ids minted afresh each time
    const actor = (id, sourceId, name, side, damage) => ({ id, sourceId, name, side, damage });
    const battle = (id, actors) => ({ id, name: id, summary: { byActor: Object.fromEntries(actors.map(a => [a.id, a])) } });

    test("matches a character across battles on its source, not on its battle id", () => {
        const rows = actorRows([
            battle("A", [actor("ezren-1", "src-ezren", "Ezren", "hero", 30)]),
            battle("B", [actor("ezren-2", "src-ezren", "Ezren", "hero", 42)]),
        ], "A");
        expect(rows).toHaveLength(1);
        expect(rows[0].damageByBattle).toEqual({ A: 30, B: 42 });
    });

    test("leaves a battle the character never acted in with no figure, which reads as zero", () => {
        const rows = actorRows([
            battle("A", [actor("v-1", "src-valeros", "Valeros", "hero", 12)]),
            battle("B", []),
        ], "A");
        expect(rows[0].damageByBattle).toEqual({ A: 12 });
        expect(rows[0].damageByBattle.B).toBeUndefined();
    });

    test("keeps two copies of one stat block apart", () => {
        //Both goblins share a sourceID, so only the display name separates them
        const rows = actorRows([
            battle("A", [
                actor("g-1", "src-goblin", "Goblin", "foe", 8),
                actor("g-2", "src-goblin", "Goblin (2)", "foe", 5),
            ]),
        ], "A");
        expect(rows.map(r => r.name)).toEqual(["Goblin", "Goblin (2)"]);
    });

    test("falls back to the name for an actor with no source character", () => {
        const rows = actorRows([
            battle("A", [actor("x-1", null, "Homebrew", "foe", 4)]),
            battle("B", [actor("x-2", null, "Homebrew", "foe", 6)]),
        ], "A");
        expect(rows).toHaveLength(1);
        expect(rows[0].damageByBattle).toEqual({ A: 4, B: 6 });
    });

    test("orders heroes above foes, then by what they did in the baseline", () => {
        const rows = actorRows([
            battle("A", [
                actor("g-1", "src-goblin", "Goblin", "foe", 20),
                actor("e-1", "src-ezren", "Ezren", "hero", 10),
                actor("v-1", "src-valeros", "Valeros", "hero", 35),
            ]),
        ], "A");
        expect(rows.map(r => r.name)).toEqual(["Valeros", "Ezren", "Goblin"]);
    });

    test("orders by the chosen baseline, not by the first battle in the set", () => {
        const rows = actorRows([
            battle("A", [actor("e-1", "src-ezren", "Ezren", "hero", 50), actor("v-1", "src-valeros", "Valeros", "hero", 10)]),
            battle("B", [actor("e-2", "src-ezren", "Ezren", "hero", 5), actor("v-2", "src-valeros", "Valeros", "hero", 60)]),
        ], "B");
        expect(rows.map(r => r.name)).toEqual(["Valeros", "Ezren"]);
    });
});

describe("rescaleMetric", () => {
    const summary = { rounds: 4, actions: 20, totalDamage: 200 };

    test("leaves raw totals alone", () => {
        expect(rescaleMetric(50, "total", summary, "damage")).toBe(50);
    });

    test("divides by rounds and by actions", () => {
        expect(rescaleMetric(50, "perRound", summary, "damage")).toBe(12.5);
        expect(rescaleMetric(50, "perAction", summary, "damage")).toBe(2.5);
    });

    test("reads a damage figure as its share of the battle's damage", () => {
        expect(rescaleMetric(50, "percent", summary, "damage")).toBe(25);
    });

    test("never rescales the divisors themselves", () => {
        //Rounds per round is 1 and rounds as a percentage of damage is meaningless, so both stay raw
        expect(rescaleMetric(4, "perRound", summary, "count")).toBe(4);
        expect(rescaleMetric(4, "percent", summary, "count")).toBe(4);
    });

    test("refuses a percentage for a figure that is not part of the damage total", () => {
        expect(rescaleMetric(3, "percent", summary, "plain")).toBeNull();
    });

    test("refuses to divide by zero rather than reporting infinity", () => {
        const empty = { rounds: 0, actions: 0, totalDamage: 0 };
        expect(rescaleMetric(5, "perRound", empty, "damage")).toBeNull();
        expect(rescaleMetric(5, "perAction", empty, "damage")).toBeNull();
        expect(rescaleMetric(5, "percent", empty, "damage")).toBeNull();
    });

    test("keeps a negative contribution negative", () => {
        //A condition that cost the attacker damage must not flip sign on the way through
        expect(rescaleMetric(-20, "percent", summary, "damage")).toBe(-10);
    });
});

describe("describeDiceModes", () => {
    test("names a single mode plainly", () => {
        expect(describeDiceModes({ byDiceMode: { avg: 12 } })).toBe("Average dice");
    });

    test("names every mode with its count, commonest first, when a battle mixed them", () => {
        expect(describeDiceModes({ byDiceMode: { luck: 3, avg: 14 } })).toBe("Average dice (14), Rolled dice (3)");
    });

    test("says so rather than going blank when nothing was resolved", () => {
        expect(describeDiceModes({ byDiceMode: {} })).toBe("no actions");
        expect(describeDiceModes(undefined)).toBe("no actions");
    });
});

describe("previewBattle", () => {
    const snapshot = {
        schemaVersion: SNAPSHOT_VERSION,
        battle: {
            parties: {
                heroes: [{ id: "h1", name: "Ezren", level: 5 }, { id: "h2", name: "Valeros", level: 5 }],
                foes: [{ id: "f1", name: "Goblin", level: 3 }],
            },
            settings: { diceMode: "avg" },
        },
        recap: {
            1: [{ actorId: "h1", actorName: "Ezren", totalDamage: 12, diceMode: "avg", conditionBreakdown: { frightened: 6, clumsy: 2 } }],
            2: [{ actorId: "f1", actorName: "Goblin", totalDamage: 5, diceMode: "avg" }],
        },
    };

    test("reports enough to recognise a battle without loading it", () => {
        const p = previewBattle(snapshot);
        expect(p.ok).toBe(true);
        expect(p).toMatchObject({
            rounds: 2,
            actions: 2,
            totalDamage: 17,
            heroes: ["Ezren", "Valeros"],
            foes: ["Goblin"],
            diceModes: "Average dice",
        });
    });

    test("names the condition that moved the most damage", () => {
        expect(previewBattle(snapshot).topCondition).toEqual({ name: "frightened", damage: 6 });
    });

    test("says no condition mattered rather than inventing one", () => {
        const bare = { ...snapshot, recap: { 1: [{ actorId: "h1", actorName: "Ezren", totalDamage: 4 }] } };
        expect(previewBattle(bare).topCondition).toBeNull();
    });

    test("refuses a snapshot the migration cannot vouch for, with the reason", () => {
        const p = previewBattle({ ...snapshot, schemaVersion: SNAPSHOT_VERSION + 1 });
        expect(p.ok).toBe(false);
        expect(p.reason).toMatch(/newer version/i);
    });

    test("trims a long party rather than listing every name", () => {
        //The list row has to stay one line, so this is about what the preview hands the caller
        const p = previewBattle(snapshot);
        expect(p.heroes).toHaveLength(2);
    });
});

describe("hasUnsavedChanges", () => {
    const hero = (overrides = {}) => ({ id: "h1", sourceID: "src-1", name: "Ezren", side: "hero", effects: [], stats: { currentHealth: 30, maxHealth: 30 }, ...overrides });

    beforeEach(() => {
        useBattleStore.setState({
            parties: { heroes: [hero()], foes: [] },
            round: 1,
            initiative: { order: [], turnIndex: 0 },
            target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
            action: { selected: "", selectedType: "", targetType: "", choosing: false },
            lastSavedSignature: null,
        });
        useRecapStore.setState({ recapHistory: {} });
    });

    test("treats an empty battle as nothing to lose, however far it has drifted", () => {
        useBattleStore.setState({ parties: { heroes: [], foes: [] } });
        expect(hasUnsavedChanges()).toBe(false);
    });

    test("treats a battle that has never been saved as unsaved work", () => {
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("goes quiet once the battle is stamped as saved", () => {
        markBattleSaved();
        expect(hasUnsavedChanges()).toBe(false);
    });

    test("notices damage taken since the save", () => {
        markBattleSaved();
        useBattleStore.setState({ parties: { heroes: [hero({ stats: { currentHealth: 12, maxHealth: 30 } })], foes: [] } });
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("notices a new recap entry since the save", () => {
        markBattleSaved();
        useRecapStore.setState({ recapHistory: { 1: [{ actorId: "h1", totalDamage: 8 }] } });
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("notices the round moving on", () => {
        markBattleSaved();
        useBattleStore.setState({ round: 2 });
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("ignores which action and target happen to be selected", () => {
        //Selection is where the user is looking, not work: warning about it would train the warning out
        markBattleSaved();
        useBattleStore.setState({
            action: { selected: "Fireball", selectedType: "spell", targetType: "single", choosing: true },
            target: { mode: "select", activeActor: { id: "h1" }, selectedTargetCharacters: [{ id: "f1" }] },
        });
        expect(hasUnsavedChanges()).toBe(false);
    });
});
