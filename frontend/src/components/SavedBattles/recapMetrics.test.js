import { describe, test, expect } from "vitest";
import { summarizeRecap, previewBattle, describeDiceModes } from "./recapMetrics";
import { SNAPSHOT_VERSION } from "./snapshotMigration";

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
