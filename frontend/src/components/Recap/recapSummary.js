import { entryCounterfactualTotals } from "../../utils/buildRecapEntry";

/*
    Readings taken over the whole recap history, shared by the full recap page and the compact
    summary in the simulator so the two can never quote different totals for the same fight.
    Pure functions over the recapStore shape: no store access, so they are testable and safe to
    call from a memo.
*/

//Newest round first, which is the order both the page and the panel read in
export function roundNumbers(recapHistory) {
    return Object.keys(recapHistory ?? {}).map(Number).sort((a, b) => b - a);
}

export function allEntries(recapHistory) {
    return roundNumbers(recapHistory).flatMap(r => recapHistory[r] ?? []);
}

/*
    Whether every action here was resolved on expected values. A percentage of total damage compares
    against expected damage, so rolled or chosen outcomes have no share to quote and the recap says
    so in place rather than dropping the number (see SuppressedPercent).
*/
export function isExpectedValueOnly(entries = []) {
    return entries.every(e => (e.targets ?? []).every(t => !t.outcomeKey));
}

/*
    Session totals. luckDelta stays null rather than 0 when nothing in the fight produced it, so the
    UI can leave the row out instead of claiming a real zero.
*/
export function summarizeSession(recapHistory) {
    const rounds = roundNumbers(recapHistory);
    const entries = allEntries(recapHistory);

    let totalDamage = 0;
    let luckDelta = null;
    const conditions = {};
    const hypotheticals = new Map();

    entries.forEach(entry => {
        totalDamage += entry.totalDamage ?? 0;
        if (entry.totalLuckDelta !== null && entry.totalLuckDelta !== undefined)
            luckDelta = (luckDelta ?? 0) + entry.totalLuckDelta;
        Object.values(entryCounterfactualTotals(entry)).forEach(({ key, label, damageGain }) => {
            const running = hypotheticals.get(key) ?? { key, label, damageGain: 0 };
            running.damageGain += damageGain ?? 0;
            hypotheticals.set(key, running);
        });
        Object.entries(entry.conditionBreakdown ?? {}).forEach(([name, gain]) => {
            conditions[name] = (conditions[name] ?? 0) + gain;
        });
    });

    const conditionBreakdown = Object.entries(conditions).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

    return {
        rounds,
        avgOnly: isExpectedValueOnly(entries),
        roundCount: rounds.length,
        actionCount: entries.length,
        totalDamage,
        luckDelta,
        /*
            One row per hypothesis, biggest first. Alternatives, not parts of a whole: each is the
            same fight rerun under one debuff it did not have, so they must never be summed.
        */
        counterfactuals: [...hypotheticals.values()]
            .filter(c => c.damageGain !== 0)
            .sort((a, b) => Math.abs(b.damageGain) - Math.abs(a.damageGain)),
        conditionBreakdown,
        topCondition: conditionBreakdown[0] ?? null,
    };
}
