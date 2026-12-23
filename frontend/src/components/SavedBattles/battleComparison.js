import { DICE_MODE_LABELS } from "../../data/diceModes";

//Average level of a side, or null when the battle has nobody on it
function averageLevel(party = []) {
    if (party.length === 0) return null;
    return party.reduce((sum, c) => sum + (c.level ?? 1), 0) / party.length;
}

/*
    Level gap between the two battles, per side. Two encounters fought at different levels produce
    damage totals that cannot be read against each other, and nothing else in the comparison would
    reveal it. Returns [] when both sides line up or a battle has no parties to measure.
*/
export function compareLevels(partiesA, partiesB, tolerance = 1) {
    return ["heroes", "foes"]
        .map(side => ({ side, a: averageLevel(partiesA?.[side]), b: averageLevel(partiesB?.[side]) }))
        .filter(({ a, b }) => a !== null && b !== null && Math.abs(a - b) > tolerance)
        .map(({ side, a, b }) => ({
            side: side === "heroes" ? "Heroes" : "Foes",
            a: Math.round(a * 10) / 10,
            b: Math.round(b * 10) / 10,
            gap: Math.round(Math.abs(a - b) * 10) / 10,
        }));
}

/*
    Settings that decide whether two battles can be put in the same table.

    "units" means the setting changes what a damage number means, so totals across a mismatch are not
    the same quantity and the comparison is invalid. "conduct" means the fight was run differently but
    the numbers are still damage, so the reader just needs to know.
*/
export const COMPARABILITY_SETTINGS = [
    { key: "diceMode", label: "Dice mode", kind: "units", format: v => DICE_MODE_LABELS[v] ?? "unrecorded" },
    { key: "ignoreHP", label: "Ignore HP changes", kind: "units", format: v => (v ? "on" : "off") },
    { key: "capOverkill", label: "Cap overkill damage", kind: "units", format: v => (v ? "on" : "off") },
    { key: "autoDecrementConditions", label: "Auto-tick durations", kind: "conduct", format: v => (v ? "on" : "off") },
    { key: "autoActions", label: "Ignore action cost", kind: "conduct", format: v => (v ? "on" : "off") },
    { key: "autoMAP", label: "Auto MAP", kind: "conduct", format: v => (v ? "on" : "off") },
];

/*
    Differences between two battles' settings, worst first. `kind: "units"` entries invalidate the
    comparison outright; `kind: "conduct"` entries are worth reading but leave the table meaningful.
*/
export function compareSettings(a = {}, b = {}) {
    return COMPARABILITY_SETTINGS
        .filter(s => (a?.[s.key] ?? null) !== (b?.[s.key] ?? null))
        .map(s => ({ key: s.key, label: s.label, kind: s.kind, a: s.format(a?.[s.key]), b: s.format(b?.[s.key]) }))
        .sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "units" ? -1 : 1));
}

/*
    Everything the compare table has to warn about, for a set of battles read against one baseline.
    Each battle is { id, name, summary, settings, parties, migrationNotes }. `migrationNotes` is what
    the migration could not vouch for, not the user's own note about the run.

    Every warning is measured against the baseline rather than between all pairs: a comparison here is
    a set of readings against one control, so a setting the baseline and one variant share is not worth
    reporting even when a third battle disagrees with both.
*/
export function comparisonWarnings(battles = [], baselineId = null) {
    const baseline = battles.find(b => b.id === baselineId) ?? battles[0] ?? null;
    const others = baseline ? battles.filter(b => b.id !== baseline.id) : [];
    const diffsPerBattle = others.map(b => ({ battle: b, diffs: compareSettings(baseline.settings, b.settings) }));
    const byKind = (kind) => diffsPerBattle
        .map(({ battle, diffs }) => ({ name: battle.name, diffs: diffs.filter(d => d.kind === kind) }))
        .filter(x => x.diffs.length > 0);

    return {
        baseline,
        others,
        //Settings that change what a damage number means, so the table is not a like-for-like reading
        invalidating: byKind("units"),
        //Settings that change how the fight was run while leaving the numbers the same quantity
        conduct: byKind("conduct"),
        levelGaps: others
            .map(b => ({ name: b.name, gaps: compareLevels(baseline.parties, b.parties) }))
            .filter(x => x.gaps.length > 0),
        //Battles whose own totals mix resolution modes, which no baseline can correct for
        mixedMode: battles.filter(b => Object.keys(b.summary.byDiceMode ?? {}).length > 1),
        unmatched: battles.filter(b => (b.summary.unmatchedActors ?? []).length > 0),
        migrationNotes: battles.filter(b => (b.migrationNotes ?? []).length > 0),
    };
}

/*
    How a figure in the compare table is scaled before it is read.

    Totals alone cannot answer "did the debuff build do more" across fights of different lengths: six
    rounds beats three on raw damage almost regardless of what was being tested. Per round and per
    action divide that out; percent asks what share of the fight's damage a line was worth, which is
    the contribution question stated directly.
*/
export const METRIC_VIEWS = [
    { key: "total", label: "Totals" },
    { key: "perRound", label: "Per round" },
    { key: "perAction", label: "Per action" },
    { key: "percent", label: "% of damage" },
];

/*
    Rescales one raw figure for the chosen view, given the summary it came from.

    `kind` says what the figure is: "count" for the divisors themselves (rounds, actions), which are
    left alone so the table keeps stating the shape of each fight; "damage" for figures that are part
    of the battle's damage total and so have a meaningful share of it; "plain" for everything else,
    which divides but has no total to be a percentage of.

    Returns null when the view cannot express that figure, so the caller shows a dash rather than a
    number nobody can interpret.
*/
export function rescaleMetric(value, view, summary, kind = "plain") {
    if (view === "total" || kind === "count") return value;
    if (view === "percent") {
        if (kind !== "damage") return null;
        return summary.totalDamage ? (value / summary.totalDamage) * 100 : null;
    }
    const divisor = view === "perRound" ? summary.rounds : summary.actions;
    return divisor ? value / divisor : null;
}

//Heroes above foes, then anything the parties could not place
const sideRank = (side) => (side === "hero" ? 0 : side === "foe" ? 1 : 2);

/*
    One row per character for the compare table's per-actor section, unioned across every battle in the
    set: { key, name, side, damageByBattle: { [battleId]: damage } }. A battle where that character
    never acted simply has no entry, which reads as 0.

    Rows are keyed on sourceID (the saved character a battle copy was made from) plus the display name,
    not on the battle character's own id: that id is minted when the character is added to a fight, so
    it never matches the same character in a second run. The name is part of the key so two copies of
    one stat block ("Goblin" and "Goblin (2)") stay separate rows. An actor with no sourceID falls back
    to its name alone, which is why two unrelated characters sharing a name merge into one row there.
*/
export function actorRows(battles = [], baselineId = null) {
    const baseline = battles.find(b => b.id === baselineId) ?? battles[0] ?? null;
    const rows = new Map();

    battles.forEach(b => {
        Object.values(b.summary.byActor ?? {}).forEach(a => {
            const key = a.sourceId ? `${a.sourceId}:${a.name}` : `name:${a.name}`;
            if (!rows.has(key)) rows.set(key, { key, name: a.name, side: a.side, damageByBattle: {} });
            const row = rows.get(key);
            row.damageByBattle[b.id] = (row.damageByBattle[b.id] ?? 0) + a.damage;
            //The baseline names the row, so the control's labels are the ones read down the table
            if (baseline && b.id === baseline.id) { row.name = a.name; row.side = a.side; }
        });
    });

    return [...rows.values()].sort((x, y) => {
        const bySide = sideRank(x.side) - sideRank(y.side);
        if (bySide !== 0) return bySide;
        const byDamage = (y.damageByBattle[baseline?.id] ?? 0) - (x.damageByBattle[baseline?.id] ?? 0);
        return byDamage !== 0 ? byDamage : x.name.localeCompare(y.name);
    });
}
