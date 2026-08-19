import { describe, test, expect } from "vitest";
import { comparisonToCSV, comparisonToJSON, battleToJSON, safeFilename } from "./exportComparison";
import { buildComparisonTable } from "./comparisonTable";

/*
    An export is the copy of a comparison that leaves the app and gets argued over, so the thing that
    matters most is that it says the same as the screen: the same rows, the same figures, and the view
    they were read at, since 142 and 18.4% are one row read two ways.
*/

const column = (id, name, overrides = {}) => ({
    id,
    name,
    notes: "",
    tags: [],
    settings: { diceMode: "avg" },
    summary: {
        rounds: 4,
        actions: 20,
        totalDamage: 200,
        heroDamage: 150,
        foeDamage: 50,
        conditionDamage: 40,
        offGuardDamage: 0,
        critSpecDamage: 0,
        kills: 1,
        damagePrevented: 10,
        preventedByResistance: 10,
        preventedByImmunity: 0,
        preventedByTempHP: 0,
        preventedByDebuffs: 0,
        addedByWeakness: 0,
        byCondition: { frightened: 40 },
        byActor: { h1: { id: "h1", sourceId: "src-ezren", name: "Ezren", side: "hero", damage: 150 } },
        byDiceMode: { avg: 20 },
        unmatchedActors: [],
        ...overrides.summary,
    },
    ...overrides,
});

describe("buildComparisonTable", () => {
    test("puts every figure the table shows into rows, baseline column first", () => {
        const sections = buildComparisonTable([column("a", "Control"), column("b", "Variant")], "total");
        const results = sections.find(s => s.title === "Results");
        const total = results.rows.find(r => r.key === "totalDamage");
        expect(total.cells.map(c => c.battleId)).toEqual(["a", "b"]);
        expect(total.cells.map(c => c.value)).toEqual([200, 200]);
    });

    test("rescales every cell for the chosen view", () => {
        const sections = buildComparisonTable([column("a", "Control")], "perRound");
        const total = sections.find(s => s.title === "Results").rows.find(r => r.key === "totalDamage");
        expect(total.cells[0].value).toBe(50);
    });

    test("leaves a cell null where the view cannot express the figure", () => {
        const sections = buildComparisonTable([column("a", "Control")], "percent");
        const kills = sections.find(s => s.title === "Results").rows.find(r => r.key === "kills");
        expect(kills.cells[0].value).toBeNull();
    });

    test("drops a section with nothing in it rather than printing an empty heading", () => {
        const bare = column("a", "Control", { summary: { byCondition: {}, byActor: {} } });
        const titles = buildComparisonTable([bare], "total").map(s => s.title);
        expect(titles).not.toContain("Damage added per condition");
        expect(titles).not.toContain("Damage dealt per actor");
    });
});

describe("comparisonToCSV", () => {
    test("writes one column per battle under a header naming the baseline and the view", () => {
        const csv = comparisonToCSV([column("a", "Control"), column("b", "Variant")], "perRound");
        const lines = csv.split("\r\n");
        expect(lines[0]).toBe("Figures read as,Per round");
        expect(lines[1]).toBe("Baseline,Control");
        expect(csv).toContain("Metric,Control,Variant");
    });

    test("writes figures raw so a spreadsheet can do arithmetic on them", () => {
        const csv = comparisonToCSV([column("a", "Control")], "percent");
        //75% of the damage, written as the number and not as "75%"
        expect(csv).toContain("Hero party damage,75");
        expect(csv).not.toContain("75%");
    });

    test("quotes a field holding a comma and doubles an embedded quote", () => {
        const csv = comparisonToCSV([column("a", 'Fear, round 2 "control"')], "total");
        expect(csv).toContain('"Fear, round 2 ""control"""');
    });

    test("quotes a note that runs onto another line rather than breaking the row", () => {
        const csv = comparisonToCSV([column("a", "Control", { notes: "line one\nline two" })], "total");
        expect(csv).toContain('"line one\nline two"');
    });

    test("leaves a cell the view cannot express empty rather than writing null", () => {
        const csv = comparisonToCSV([column("a", "Control")], "percent");
        expect(csv).toContain("Kills,\r\n");
    });

    test("carries the actor rows the screen shows", () => {
        const csv = comparisonToCSV([column("a", "Control")], "total");
        expect(csv).toContain("Ezren (hero),150");
    });
});

describe("comparisonToJSON", () => {
    test("keeps the view, the baseline and every battle's summary", () => {
        const parsed = JSON.parse(comparisonToJSON([column("a", "Control"), column("b", "Variant")], "perAction"));
        expect(parsed.view).toBe("perAction");
        expect(parsed.baseline).toBe("Control");
        expect(parsed.battles.map(b => b.name)).toEqual(["Control", "Variant"]);
        expect(parsed.battles[0].summary.totalDamage).toBe(200);
    });

    test("carries the same table the CSV and the screen are built from", () => {
        const parsed = JSON.parse(comparisonToJSON([column("a", "Control")], "total"));
        expect(parsed.table.map(s => s.title)).toContain("Results");
    });
});

describe("battleToJSON", () => {
    test("keeps the snapshot whole, with what it was filed under", () => {
        const parsed = JSON.parse(battleToJSON({
            name: "Control",
            notes: "no Fear this time",
            tags: ["control"],
            data: { schemaVersion: 3, battle: {}, recap: {} },
        }));
        expect(parsed.name).toBe("Control");
        expect(parsed.notes).toBe("no Fear this time");
        expect(parsed.tags).toEqual(["control"]);
        expect(parsed.data.schemaVersion).toBe(3);
    });
});

describe("safeFilename", () => {
    test("strips what a filesystem will not take", () => {
        expect(safeFilename("Fear/round 2: v1")).toBe("Fearround 2 v1");
    });

    test("falls back to a name rather than producing an empty one", () => {
        expect(safeFilename("///")).toBe("battle");
        expect(safeFilename("")).toBe("battle");
    });
});
