import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { aggregate, distributionOf } from "../../../modules/encounter/aggregate.js";
import { normaliseScenario } from "../../../modules/encounter/scenario.js";
import { normaliseLine } from "../../../modules/encounter/plan/select.js";

/*
    What the screen reads. The cases worth pinning are the ones a mean gets wrong: a two-humped fight,
    a run stopped by the cap, a damage figure censored by the creature dying, and a line that never
    fired at all and would otherwise be missing rather than reported as never having fired.
*/

const scenario = normaliseScenario({
    name: "one on one", seed: 11, runs: 4, roundCap: 10,
    heroes: [{
        id: "striker", label: "melee striker", characterId: "c1",
        plan: { lines: [
            normaliseLine({ id: "shout", action: { name: "Demoralize", type: "global_action" }, targeting: "lowestHP" }),
            normaliseLine({ id: "strike", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP" }),
        ] },
    }],
    foes: [{
        id: "foe-1", label: "the ogre", characterId: "c2",
        plan: { lines: [normaliseLine({ id: "strike", action: { name: "Club", type: "weapon" }, targeting: "lowestHP" })] },
    }],
});

const record = (runIndex, overrides = {}) => ({
    runIndex, rounds: 3, outcome: "heroesWin",
    damageByActor: {}, rawDamageByActor: {}, damageTakenByActor: {},
    lineFirings: {}, lineOutcomes: {}, passedOver: {}, conditionLandings: [],
    assumptionDraws: {}, downed: [],
    ...overrides,
});

const batchOf = (records, extra = {}) => ({
    records, ran: records.length, asked: records.length, failures: [], elapsedMs: 12, ...extra,
});

describe("a distribution rather than a mean", () => {
    test("the percentiles and the interval on the mean are different claims", () => {
        const d = distributionOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        assert.equal(d.n, 10);
        assert.equal(d.median, 5);
        assert.equal(d.mean, 5.5);
        assert.equal(d.min, 1);
        assert.equal(d.max, 10);
        //The spread is wide and the mean is still pinned down inside it
        assert.ok(d.p90 - d.p10 > d.meanInterval[1] - d.meanInterval[0]);
    });

    test("a two-humped fight comes back with two humps in it", () => {
        const twoHumps = [...Array(20).fill(2), ...Array(20).fill(8)];
        const d = distributionOf(twoHumps);
        const bars = d.histogram.filter(b => b.count > 0);
        assert.equal(bars.length, 2);
        assert.deepEqual(bars.map(b => b.from), [2, 8]);
        //And the mean sits in the trough, where no fight ever landed
        assert.equal(d.mean, 5);
        assert.equal(d.histogram.find(b => b.from === 5).count, 0);
    });

    test("whole numbers over a short range get a bar each, so rounds 3 and 4 stay apart", () => {
        const d = distributionOf([1, 2, 2, 3, 3, 3, 4]);
        assert.deepEqual(d.histogram.map(b => b.count), [1, 2, 3, 1]);
    });

    test("a wide spread is bucketed rather than turned into five hundred bars", () => {
        const d = distributionOf(Array.from({ length: 500 }, (_, i) => i));
        assert.equal(d.histogram.length, 16);
        assert.equal(d.histogram.reduce((s, b) => s + b.count, 0), 500);
    });

    test("nothing to average is empty rather than NaN", () => {
        assert.deepEqual(distributionOf([]).mean, null);
        assert.deepEqual(distributionOf([]).histogram, []);
    });
});

describe("what comes back from a batch", () => {
    test("outcomes are counts against a stated total, never percentages", () => {
        const result = aggregate({ scenario, batch: batchOf([
            record(0), record(1), record(2, { outcome: "foesWin" }), record(3, { outcome: "unfinished" }),
        ]) });
        assert.deepEqual(result.outcomes, { of: 4, heroesWin: 2, foesWin: 1, mutualDefeat: 0, unfinished: 1 });
    });

    test("a run stopped by the cap is counted, not folded into how long fights take", () => {
        const result = aggregate({ scenario, batch: batchOf([
            record(0, { rounds: 2 }), record(1, { rounds: 2 }), record(2, { rounds: 10, outcome: "unfinished" }),
        ]) });
        assert.equal(result.rounds.n, 2, "the unfinished run is not in the shape");
        assert.equal(result.rounds.max, 2, "and cannot drag the tail out to the cap");
        assert.equal(result.outcomes.unfinished, 1);
    });

    test("damage taken never travels without the count of runs it was censored in", () => {
        const result = aggregate({ scenario, batch: batchOf([
            record(0, { damageTakenByActor: { striker: 60 }, downed: ["striker"] }),
            record(1, { damageTakenByActor: { striker: 12 } }),
        ]) });
        assert.equal(result.byActor.striker.damageTaken.max, 60);
        assert.equal(result.byActor.striker.downedIn, 1);
    });

    test("dealt is reported capped and raw, so overkill does not hide a build", () => {
        const result = aggregate({ scenario, batch: batchOf([
            record(0, { damageByActor: { striker: 50 }, rawDamageByActor: { striker: 73 } }),
        ]) });
        assert.equal(result.byActor.striker.damageDealt.mean, 50);
        assert.equal(result.byActor.striker.rawDamageDealt.mean, 73);
    });

    test("a creature that did nothing still gets a row, rather than being absent from the readout", () => {
        const result = aggregate({ scenario, batch: batchOf([record(0)]) });
        assert.deepEqual(Object.keys(result.byActor).sort(), ["foe-1", "striker"]);
        assert.equal(result.byActor["foe-1"].label, "the ogre");
    });
});

describe("the line table", () => {
    const withLines = batchOf([
        record(0, {
            lineFirings: { "striker:strike": 2, "foe-1:strike": 3 },
            lineOutcomes: { "striker:strike": { success: 1, failure: 1 } },
            passedOver: { "striker:shout": { spent: 0, illegal: 0, guardFailed: 1, unanswered: 0 } },
        }),
        record(1, {
            lineFirings: { "striker:strike": 1 },
            lineOutcomes: { "striker:strike": { criticalSuccess: 1 } },
            passedOver: { "striker:shout": { spent: 2, illegal: 0, guardFailed: 0, unanswered: 0 } },
        }),
    ]);

    const rowFor = (result, slotId, lineId) => result.lines.find(r => r.slotId === slotId && r.lineId === lineId);

    test("every line in the plan gets a row, including one that never fired", () => {
        const result = aggregate({ scenario, batch: withLines });
        assert.equal(result.lines.length, 3);
        const shout = rowFor(result, "striker", "shout");
        assert.equal(shout.fired, 0);
        assert.equal(shout.firedIn, 0);
    });

    test("fired and fired-in-a-run are different numbers and both are reported", () => {
        const strike = rowFor(aggregate({ scenario, batch: withLines }), "striker", "strike");
        assert.equal(strike.fired, 3);
        assert.equal(strike.firedIn, 2);
        assert.equal(strike.of, 2);
    });

    test("two slots carrying the same line id keep their own rows", () => {
        const result = aggregate({ scenario, batch: withLines });
        assert.equal(rowFor(result, "striker", "strike").fired, 3);
        assert.equal(rowFor(result, "foe-1", "strike").fired, 3);
    });

    test("being spent is counted beside illegal and guarded out, so a held-back line reads as held back", () => {
        const shout = rowFor(aggregate({ scenario, batch: withLines }), "striker", "shout");
        assert.equal(shout.spent, 2);
        assert.equal(shout.guardFailed, 1);
        assert.equal(shout.illegal, 0);
    });

    test("what a line's rolls came to is summed across the batch, so fired and landed stay apart", () => {
        const strike = rowFor(aggregate({ scenario, batch: withLines }), "striker", "strike");
        assert.deepEqual(strike.outcomes, { success: 1, failure: 1, criticalSuccess: 1 });
    });
});

describe("what landed and what was assumed", () => {
    test("a condition is counted in runs as well as in applications", () => {
        const landing = { slug: "frightened", appliedByAction: "Demoralize", on: "foe-1" };
        const result = aggregate({ scenario, batch: batchOf([
            record(0, { conditionLandings: [{ ...landing }, { ...landing }] }),
            record(1, { conditionLandings: [{ ...landing }] }),
            record(2, { conditionLandings: [] }),
        ]) });
        const frightened = result.conditions.find(c => c.slug === "frightened");
        assert.equal(frightened.landings, 3, "three applications");
        assert.equal(frightened.landedIn, 2, "across two of the three runs");
        assert.equal(frightened.of, 3);
    });

    test("the board is reported as what it did, not only as what was declared", () => {
        const result = aggregate({ scenario, batch: batchOf([
            record(0, { assumptionDraws: { striker: [{ flanking: true, spendsMoving: false, inReach: true }] } }),
            record(1, { assumptionDraws: { striker: [{ flanking: false, spendsMoving: false, inReach: true }] } }),
        ]) });
        assert.deepEqual(result.assumptionsHeld.striker.flanking, { held: 1, of: 2 });
        assert.deepEqual(result.assumptionsHeld.striker.inReach, { held: 2, of: 2 });
    });
});

describe("the premises", () => {
    test("carry the seed, the cap and what was asked for, so two runs can be told apart", () => {
        const result = aggregate({ scenario, batch: batchOf([record(0)]) });
        assert.equal(result.premises.seed, 11);
        assert.equal(result.premises.roundCap, 10);
        assert.equal(result.premises.asked, 1);
        assert.equal(result.premises.stoppedEarly, false);
    });

    test("name the rules that are not modelled, not only the assumptions that were declared", () => {
        const result = aggregate({ scenario, batch: batchOf([record(0)]) });
        assert.ok(result.premises.notModelled.includes("reactions"));
        assert.ok(result.premises.notModelled.some(r => /immunity/i.test(r)));
    });

    test("a batch that ran out of budget says it is a smaller sample rather than pretending otherwise", () => {
        const result = aggregate({ scenario, batch: batchOf([record(0), record(1)], { ran: 2, asked: 1000 }) });
        assert.equal(result.premises.stoppedEarly, true);
        assert.equal(result.premises.ran, 2);
        assert.equal(result.premises.asked, 1000);
    });
});
