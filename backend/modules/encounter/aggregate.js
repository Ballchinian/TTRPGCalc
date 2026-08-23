/*
    What a thousand runs come back as.

    Three rules, and all three came out of what phase 0 measured rather than out of taste.

    A mean is not a distribution. Rounds ran 1 to 9 with the mode at 3 and an interquartile range of 2,
    so a party that wins six fights in ten and a party whose average fight looks like a win are not the
    same party, and no mean can tell them apart. Hence the histogram, and enough of it to show a
    two-humped fight for what it is.

    A frequency is a count. "Prone landed in 431 of 1000 runs", never 43.1% of a prone, because half a
    condition is not a thing that happens.

    Damage taken is censored, not merely spread: it piles up at exactly the creature's maximum hit
    points, because a dead hero stops taking damage. So it never travels alone. Every damage-taken
    figure carries the number of runs that creature went down in, or it reads as though the party in
    the 312 fights where it died merely had a bad day.

    One more, from the probe's finding about Demoralize's missing immunity: the premises name the rules
    that are NOT modelled as well as the assumptions that were declared. Every rule the engine does not
    hold is a rule a plan is free to exploit, and a priority list is a very small optimiser.
*/

import { premisesOf } from "./scenario.js";
import { lineKey } from "./plan/select.js";

//More bars than this stops being a shape anyone reads off a card
const MAX_BUCKETS = 16;

const round2 = (n) => Math.round(n * 100) / 100;

/*
    One bar per value while the values are few and whole, which is what a rounds histogram wants, and
    equal-width buckets otherwise. A damage histogram bucketed per point would be five hundred bars of
    noise; a rounds histogram bucketed into sixteenths would put rounds 3 and 4 in the same bar, which
    is the one distinction it exists to draw.
*/
function histogramOf(sorted) {
    const lo = sorted[0];
    const hi = sorted[sorted.length - 1];
    if (lo === hi) return [{ from: lo, to: lo, count: sorted.length }];

    if (sorted.every(Number.isInteger) && hi - lo + 1 <= MAX_BUCKETS) {
        const counts = new Map();
        for (const v of sorted) counts.set(v, (counts.get(v) ?? 0) + 1);
        return Array.from({ length: hi - lo + 1 }, (_, i) => ({
            from: lo + i, to: lo + i, count: counts.get(lo + i) ?? 0,
        }));
    }

    const width = (hi - lo) / MAX_BUCKETS;
    const buckets = Array.from({ length: MAX_BUCKETS }, (_, i) => ({
        from: round2(lo + i * width), to: round2(lo + (i + 1) * width), count: 0,
    }));
    for (const v of sorted) buckets[Math.min(MAX_BUCKETS - 1, Math.floor((v - lo) / width))].count += 1;
    return buckets;
}

const EMPTY_DISTRIBUTION = Object.freeze({
    n: 0, min: null, max: null, mean: null, median: null,
    p10: null, p25: null, p75: null, p90: null, meanInterval: null, histogram: [],
});

/*
    The spread and the interval on the mean, which are two different claims. The percentiles say how
    much one fight varies from the next; the interval says how well a thousand of them pinned the
    average down. Phase 0's fear answer was "+0.11 rounds [0.07, 0.15]", and neither half of that reads
    without the other: the number alone looks like nothing and the spread alone looks like noise.
*/
export function distributionOf(values) {
    const n = values.length;
    if (n === 0) return { ...EMPTY_DISTRIBUTION };

    const sorted = [...values].sort((a, b) => a - b);
    const at = (q) => sorted[Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1))];
    const mean = sorted.reduce((a, b) => a + b, 0) / n;
    //Sample variance: a thousand runs is a sample of the fight, not the population of it
    const variance = n > 1 ? sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
    const stdErr = Math.sqrt(variance / n);

    return {
        n,
        min: sorted[0],
        max: sorted[n - 1],
        mean: round2(mean),
        median: at(0.5),
        p10: at(0.1), p25: at(0.25), p75: at(0.75), p90: at(0.9),
        meanInterval: [round2(mean - 1.96 * stdErr), round2(mean + 1.96 * stdErr)],
        histogram: histogramOf(sorted),
    };
}

const slotsOf = (scenario) => [...(scenario.heroes ?? []), ...(scenario.foes ?? [])];

/*
    One row per creature. Damage dealt is reported twice on purpose: capped answers "who did the
    killing" and saturates at what the target had left, raw answers "how hard does this build hit" and
    does not, and two builds that overkill by different amounts report the same capped number.
*/
function perCreature(scenario, records) {
    const byActor = {};
    for (const slot of slotsOf(scenario)) {
        const id = slot.id;
        byActor[id] = {
            slotId: id,
            label: slot.label ?? id,
            damageDealt: distributionOf(records.map(r => r.damageByActor?.[id] ?? 0)),
            rawDamageDealt: distributionOf(records.map(r => r.rawDamageByActor?.[id] ?? 0)),
            damageTaken: distributionOf(records.map(r => r.damageTakenByActor?.[id] ?? 0)),
            //Never read damageTaken without this
            downedIn: records.filter(r => (r.downed ?? []).includes(id)).length,
        };
    }
    return byActor;
}

/*
    The line table, which is the readout that makes the list model pay: "the Finisher line fired on 690
    of 1000 turns, was illegal on 31, its guard failed on 279, and of the 690 it landed 431" is the
    reliability of the panache economy stated as a number.

    Built from the plan rather than from what the runs happened to touch, so a line that never fired at
    all still gets a row saying so. A line absent from the table is indistinguishable from a line the
    author never wrote.
*/
function lineTable(scenario, records) {
    const rows = [];
    for (const slot of slotsOf(scenario)) {
        for (const line of slot.plan?.lines ?? []) {
            const key = lineKey(slot.id, line.id);
            const firings = records.map(r => r.lineFirings?.[key] ?? 0);
            const passed = (reason) => records.reduce((sum, r) => sum + (r.passedOver?.[key]?.[reason] ?? 0), 0);

            const outcomes = {};
            for (const record of records) {
                for (const [degree, count] of Object.entries(record.lineOutcomes?.[key] ?? {})) {
                    outcomes[degree] = (outcomes[degree] ?? 0) + count;
                }
            }

            rows.push({
                slotId: slot.id,
                lineId: line.id,
                action: line.action,
                pinnedTo: line.pin ?? null,
                fired: firings.reduce((a, b) => a + b, 0),
                //Runs where it fired at all, which is the frequency a person asks about
                firedIn: firings.filter(n => n > 0).length,
                of: records.length,
                illegal: passed("illegal"),
                guardFailed: passed("guardFailed"),
                /*
                    A `once` line reads as never passed over without this, so a plan looks like it was
                    never offered the action it deliberately held back (phase 0).
                */
                spent: passed("spent"),
                unanswered: passed("unanswered"),
                outcomes,
            });
        }
    }
    return rows;
}

/*
    Which conditions landed and how often, counted in runs as well as in applications. Frightened
    landing three times in one fight and once in three fights are different facts about a plan, so both
    numbers are here and neither is a percentage.
*/
function conditionTable(records) {
    const byKey = new Map();
    for (const record of records) {
        const seenThisRun = new Set();
        for (const landing of record.conditionLandings ?? []) {
            const key = [landing.slug, landing.appliedByAction ?? "?", landing.on].join("|");
            const row = byKey.get(key) ?? {
                slug: landing.slug,
                appliedByAction: landing.appliedByAction ?? null,
                on: landing.on,
                landings: 0,
                landedIn: 0,
            };
            row.landings += 1;
            if (!seenThisRun.has(key)) { row.landedIn += 1; seenThisRun.add(key); }
            byKey.set(key, row);
        }
    }
    return [...byKey.values()]
        .map(row => ({ ...row, of: records.length }))
        .sort((a, b) => b.landedIn - a.landedIn);
}

/*
    What the board actually did, against what was declared. A flanking chance of 0.5 that came out at
    0.5 is a check nobody needed; one that came out at 0.2 because the creature kept dying in round 2
    is the sort of thing that halves an answer without saying so.
*/
function assumptionsHeld(records) {
    const held = {};
    for (const record of records) {
        for (const [actorId, draws] of Object.entries(record.assumptionDraws ?? {})) {
            const rows = (held[actorId] ??= {
                flanking: { held: 0, of: 0 },
                spendsMoving: { held: 0, of: 0 },
                inReach: { held: 0, of: 0 },
            });
            for (const draw of draws) {
                for (const key of Object.keys(rows)) {
                    rows[key].of += 1;
                    if (draw[key]) rows[key].held += 1;
                }
            }
        }
    }
    return held;
}

/*
    Everything the screen reads, from the records one batch produced.

    The premises sit beside the numbers rather than behind a tooltip, because two runs are comparable
    only when they match, and it is the readout's job to say so rather than the user's job to remember
    what they set up an hour ago.
*/
export function aggregate({ scenario, batch }) {
    const records = batch.records ?? [];
    const of = records.length;

    const outcomes = { of, heroesWin: 0, foesWin: 0, mutualDefeat: 0, unfinished: 0 };
    for (const record of records) outcomes[record.outcome] = (outcomes[record.outcome] ?? 0) + 1;

    /*
        A run stopped by the cap ended at the cap, so folding it in would report a fight that was still
        going as a fight that took ten rounds. It is counted in outcomes and left out of the shape.
    */
    const finished = records.filter(r => r.outcome !== "unfinished");

    return {
        premises: {
            ...premisesOf(scenario),
            ran: batch.ran ?? of,
            asked: batch.asked ?? of,
            //A batch that ran out of budget is a smaller sample, not a wrong one, and says which it is
            stoppedEarly: (batch.ran ?? of) < (batch.asked ?? of),
            failures: batch.failures ?? [],
            elapsedMs: batch.elapsedMs ?? 0,
        },
        outcomes,
        //Over the fights that finished; the rest are counted in outcomes.unfinished
        rounds: distributionOf(finished.map(r => r.rounds)),
        byActor: perCreature(scenario, records),
        lines: lineTable(scenario, records),
        conditions: conditionTable(records),
        assumptionsHeld: assumptionsHeld(records),
    };
}
