import { describe, it, expect } from "vitest";
import { exampleSnapshot } from "./exampleBattle";
import { summarizeRecap, previewBattle } from "../components/SavedBattles/recapMetrics";
import { migrateSnapshot } from "../components/SavedBattles/snapshotMigration";
import { contributionByActor } from "../components/Recap/recapContribution";
import { traceCondition } from "../components/Recap/recapConditions";
import { damageSourceSlices, damagePreventedSlices, sliceTotal } from "../components/Recap/chartSlices";
import { summarizeSession } from "../components/Recap/recapSummary";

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
        expect(summarizeSession(recap).avgOnly).toBe(true);
    });
});

describe("the example shows what it was built to show", () => {
    it("credits both appliers of frightened separately", () => {
        const { actors } = contributionByActor(recap);
        const lirian = actors.find(a => a.name === "Lirian Vess");
        const brandt = actors.find(a => a.name === "Brandt Ironhale");

        //Two applications of one condition name, on two different combatants' lists
        expect(lirian.conditions.map(c => c.conditionName).sort()).toEqual(["frightened", "sickened"]);
        expect(brandt.conditions.map(c => c.conditionName)).toEqual(["frightened"]);
        //The caster deals the least and is still the second biggest contributor
        expect(lirian.dealt).toBeLessThan(brandt.dealt);
        expect(lirian.enabledOthers + lirian.enabledSelf).toBeGreaterThan(0);
        expect(lirian.prevented).toBeGreaterThan(0);
    });

    it("follows the opening Fear past the round it was cast in", () => {
        const trace = traceCondition(recap, "example-frightened-fear-r1");
        expect(trace.appliedBy.name).toBe("Lirian Vess");
        expect(trace.appliedRound).toBe(1);
        expect(trace.roundsChanged).toEqual([1, 2]);
        //Quoted verbatim by EXAMPLE_HIGHLIGHTS, so the prose beside the example cannot drift off it
        expect(trace.worth).toBe(6);
        expect(trace.prevented).toBe(4);
        //Running totals are cumulative, so the last one is the net worth of the whole instance
        expect(trace.timeline[trace.timeline.length - 1].runningTotal).toBe(trace.net);
    });

    it("charts the damage on the board without counting a condition's gain twice", () => {
        const slices = damageSourceSlices(recap);
        expect(sliceTotal(slices)).toBe(summary.totalDamage);
        expect(slices.some(s => s.kind === "conditions")).toBe(true);
        //Nothing in this fight came from a source no combatant is credited with
        expect(slices.some(s => s.kind === "neutral")).toBe(false);
    });

    it("charts prevention from both a defence and a debuff", () => {
        const slices = damagePreventedSlices(recap);
        expect(slices.find(s => s.key === "resistance").value).toBe(summary.preventedByResistance);
        expect(slices.filter(s => s.kind === "debuffs").reduce((sum, s) => sum + s.value, 0))
            .toBe(summary.preventedByDebuffs);
        //Also quoted by EXAMPLE_HIGHLIGHTS
        expect(summary.preventedByResistance).toBe(5);
        expect(summary.preventedByDebuffs).toBe(7);
    });
});
