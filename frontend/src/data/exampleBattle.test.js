import { describe, it, expect } from "vitest";
import { exampleSnapshot } from "./exampleBattle";
import { summarizeRecap, previewBattle } from "../components/SavedBattles/recapMetrics";
import { migrateSnapshot } from "../components/SavedBattles/snapshotMigration";

/*
    The example is hand written rather than resolved by the engine, so nothing else checks that its
    numbers hold together. These are the invariants a real recording satisfies for free: HP that
    matches the damage recorded against it, a side split that adds up, and per-condition impacts
    that reconcile with the totals every view reads.
*/

const snapshot = exampleSnapshot();
const { battle, recap } = snapshot;
const summary = summarizeRecap(recap, battle.parties);
const everyone = [...battle.parties.heroes, ...battle.parties.foes];
const find = (name) => everyone.find(c => c.name === name);

const damageTakenBy = (name) =>
    Object.values(recap)
        .flat()
        .flatMap(e => e.targets)
        .filter(t => t.name === name)
        .reduce((sum, t) => sum + t.damageTaken - t.healingReceived, 0);

describe("the example battle is a snapshot the app can read", () => {
    it("migrates without notes, so nothing about it is unreadable", () => {
        const result = migrateSnapshot(snapshot);
        expect(result.ok).toBe(true);
        expect(result.notes).toEqual([]);
    });

    it("previews with the fight's actual shape", () => {
        const preview = previewBattle(snapshot);
        expect(preview.ok).toBe(true);
        expect(preview.rounds).toBe(3);
        expect(preview.actions).toBe(12);
        expect(preview.diceModes).toBe("Average dice");
        expect(preview.topCondition.name).toBe("frightened");
    });

    it("leaves every combatant on the HP the recap accounts for", () => {
        everyone.forEach(c => {
            expect(c.stats.currentHealth).toBe(Math.max(0, c.stats.maxHealth - damageTakenBy(c.name)));
        });
    });

    it("kills the ogre exactly once, on the blow that took its last HP", () => {
        const kills = Object.values(recap).flat().flatMap(e => e.targets).filter(t => t.wasKilled);
        expect(kills).toHaveLength(1);
        expect(kills[0].name).toBe("Ogre Warcaller");
        expect(find("Ogre Warcaller").stats.currentHealth).toBe(0);
        expect(summary.kills).toBe(1);
    });

    it("splits every point of damage between the two sides", () => {
        expect(summary.heroDamage + summary.foeDamage).toBe(summary.totalDamage);
        expect(summary.unmatchedActors).toEqual([]);
    });

    it("resolves every action under one dice mode, so the totals are one quantity", () => {
        expect(Object.keys(summary.byDiceMode)).toEqual(["avg"]);
    });
});

describe("the example shows what it was built to show", () => {
    it("records the two casts of frightened apart from each other", () => {
        const applied = Object.values(recap).flat().flatMap(e => e.conditionsApplied);
        const frightened = applied.filter(c => c.conditionName === "frightened");

        expect(frightened.map(c => c.appliedBy.name).sort()).toEqual(["Brandt Ironhale", "Lirian Vess"]);
        expect(new Set(frightened.map(c => c.instanceId)).size).toBe(2);
    });

    it("counts the opening Fear at the figures the highlights quote", () => {
        const gains = Object.entries(recap).flatMap(([round, entries]) => entries
            .flatMap(e => e.targets)
            .flatMap(t => t.perConditionImpacts)
            .filter(i => i.instanceId === "example-frightened-fear-r1")
            .map(i => ({ round: Number(round), gain: i.damageGain })));
        const total = (keep) => gains.filter(g => keep(g.gain)).reduce((sum, g) => sum + Math.abs(g.gain), 0);

        expect(total(gain => gain > 0)).toBe(6);
        expect(total(gain => gain < 0)).toBe(4);
        expect([...new Set(gains.map(g => g.round))]).toEqual([1, 2]);
    });

    it("prevents damage through both a defence and a debuff", () => {
        expect(summary.preventedByResistance).toBe(5);
        expect(summary.preventedByDebuffs).toBe(7);
    });
});
