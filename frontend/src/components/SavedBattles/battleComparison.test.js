import { describe, test, expect } from "vitest";
import { compareSettings, compareLevels, comparisonWarnings, actorRows, rescaleMetric } from "./battleComparison";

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
