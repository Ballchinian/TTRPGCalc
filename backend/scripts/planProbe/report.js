/*
    The readouts. Frequencies are printed as frequencies ("431 of 1000"), a distribution is printed as
    quantiles and a histogram rather than a mean, and a comparison is printed as the paired difference
    with an interval on the gap rather than as two means side by side. That is section 7 of the plan
    rehearsed on throwaway code, which is the cheapest place to find out whether it reads.
*/

const fmt = (n, dp = 1) => (Number.isFinite(n) ? n.toFixed(dp) : "-");

export const mean = (xs) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);

export function sd(xs) {
    if (xs.length < 2) return 0;
    const m = mean(xs);
    return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

export function quantile(xs, q) {
    if (!xs.length) return NaN;
    const sorted = [...xs].sort((a, b) => a - b);
    const pos = (sorted.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export const summary = (xs) => ({
    n: xs.length,
    mean: mean(xs),
    sd: sd(xs),
    p05: quantile(xs, 0.05),
    p25: quantile(xs, 0.25),
    p50: quantile(xs, 0.5),
    p75: quantile(xs, 0.75),
    p95: quantile(xs, 0.95),
});

export const summaryLine = (label, xs, dp = 1) => {
    const s = summary(xs);
    return `${label.padEnd(24)} median ${fmt(s.p50, dp).padStart(6)}   `
        + `[${fmt(s.p05, dp)}, ${fmt(s.p95, dp)}] 90%   mean ${fmt(s.mean, dp)}   sd ${fmt(s.sd, dp)}`;
};

/*
    The paired difference and an interval on the gap. Both arms ran the same seed and the same run
    index, so run i of one arm and run i of the other share as many dice as their two plans allowed,
    and everything they share cancels instead of being estimated twice.
*/
export function pairedDiff(a, b) {
    const diffs = a.map((x, i) => x - b[i]);
    const m = mean(diffs);
    const se = sd(diffs) / Math.sqrt(diffs.length || 1);
    return { mean: m, se, lo: m - 1.96 * se, hi: m + 1.96 * se, n: diffs.length };
}

export const diffLine = (label, d, dp = 2) =>
    `${label.padEnd(24)} ${(d.mean >= 0 ? "+" : "")}${fmt(d.mean, dp)}   `
    + `[${(d.lo >= 0 ? "+" : "")}${fmt(d.lo, dp)}, ${(d.hi >= 0 ? "+" : "")}${fmt(d.hi, dp)}] 95%`
    + `${d.lo <= 0 && d.hi >= 0 ? "   (spans zero)" : ""}`;

/*
    Whether sharing dice between the two arms actually bought anything, which is planMode section 6's
    central claim and is cheap to check here rather than after the rng is built. Unpaired, the spread
    on the gap would be the two arms' spreads added in quadrature. Paired, it is the spread of the
    differences. The ratio is how much of the noise cancelled.
*/
export function pairingLine(a, b) {
    const unpaired = Math.sqrt(sd(a) ** 2 + sd(b) ** 2);
    const paired = sd(a.map((x, i) => x - b[i]));
    const saved = unpaired > 0 ? 1 - paired / unpaired : 0;
    return `${"noise cancelled by pairing".padEnd(24)} ${fmt(saved * 100, 0)}%   `
        + `(spread on the gap ${fmt(paired, 2)}, unpaired it would be ${fmt(unpaired, 2)})`;
}

export const countOf = (records, predicate) => records.filter(predicate).length;

export const frequency = (records, predicate, label) =>
    `${label.padEnd(24)} ${countOf(records, predicate)} of ${records.length}`;

//A text histogram, because a two-humped fight is the thing a mean cannot say
export function histogram(xs, { bins = 12, width = 44 } = {}) {
    if (!xs.length) return "  (no data)";
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    if (lo === hi) return `  ${fmt(lo, 1)} in all ${xs.length} runs`;
    //Whole numbers get one bin each: a fractional bin over rounds leaves empty bars between integers
    const whole = xs.every(Number.isInteger) && hi - lo <= bins * 2;
    if (whole) {
        const counts = Array(hi - lo + 1).fill(0);
        xs.forEach(x => { counts[x - lo] += 1; });
        const peak = Math.max(...counts);
        return counts.map((c, i) =>
            `  ${String(lo + i).padStart(6)} | ${"#".repeat(Math.round((c / peak) * width))} ${c}`
        ).join("\n");
    }
    const size = (hi - lo) / bins;
    const counts = Array(bins).fill(0);
    xs.forEach(x => {
        const idx = Math.min(bins - 1, Math.floor((x - lo) / size));
        counts[idx] += 1;
    });
    const peak = Math.max(...counts);
    return counts.map((c, i) => {
        const from = lo + i * size;
        const to = from + size;
        const bar = "#".repeat(Math.round((c / peak) * width));
        return `  ${fmt(from, 1).padStart(6)} to ${fmt(to, 1).padStart(6)} | ${bar} ${c}`;
    }).join("\n");
}

/*
    The line table, which planMode calls the most important readout in the mode. One row per line: how
    often it fired, how often it was passed over because it could not be taken, and how often because
    its guard said no.
*/
export function lineTable(records, plan) {
    const rows = plan.lines.map(line => {
        const fired = records.reduce((s, r) => s + (r.lineFirings[line.id] ?? 0), 0);
        const illegal = records.reduce((s, r) => s + (r.passedOver[line.id]?.illegal ?? 0), 0);
        const guard = records.reduce((s, r) => s + (r.passedOver[line.id]?.guardFailed ?? 0), 0);
        const spent = records.reduce((s, r) => s + (r.passedOver[line.id]?.spent ?? 0), 0);
        return { id: line.id, fired, illegal, guard, spent };
    });
    const width = Math.max(...rows.map(r => r.id.length), 4);
    const head = `  ${"line".padEnd(width)}   fired   illegal   guard failed   already spent`;
    const body = rows.map(r =>
        `  ${r.id.padEnd(width)}   ${String(r.fired).padStart(5)}   ${String(r.illegal).padStart(7)}`
        + `   ${String(r.guard).padStart(12)}   ${String(r.spent).padStart(13)}`
    );
    return [head, ...body].join("\n");
}

export const heading = (text) => `\n${text}\n${"-".repeat(text.length)}`;
