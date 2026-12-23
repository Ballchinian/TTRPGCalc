import { actorRows, rescaleMetric } from "./battleComparison";

/*
    The rows of the compare table, as data rather than as markup.

    Both the on-screen table and the CSV/JSON exports read this, so a metric can never appear in one
    and be missing from the other, and an exported figure is always the figure that was on screen.
    Formatting stays with the caller: the screen wants "18.4%" and a delta, a CSV wants the raw number.
*/

/*
    The headline metrics. `kind` decides how each responds to the view (see rescaleMetric): "count" is
    a divisor and never rescales, "damage" is part of the battle's damage total and so has a share of
    it, "plain" divides but has no total to be a percentage of. Off-guard is plain because it never
    landed: it is a hypothetical sitting outside totalDamage, so a share of that total would overstate it.
*/
export const METRICS = [
    { key: "rounds", label: "Rounds", kind: "count" },
    { key: "actions", label: "Actions taken", kind: "count" },
    { key: "totalDamage", label: "Total damage (both sides)", kind: "damage" },
    { key: "heroDamage", label: "Hero party damage", kind: "damage" },
    { key: "foeDamage", label: "Foe party damage", kind: "damage" },
    { key: "conditionDamage", label: "Damage added by conditions", kind: "damage" },
    { key: "offGuardDamage", label: "Off-guard contribution", kind: "plain" },
    { key: "critSpecDamage", label: "Crit-spec damage", kind: "damage" },
    { key: "kills", label: "Kills", kind: "plain" },
];

//Damage that never landed, split by what stopped it. Apart from METRICS because these measure the
//other side of the fight: what was removed rather than what was dealt.
export const PREVENTED_METRICS = [
    { key: "damagePrevented", label: "Damage prevented (total)" },
    { key: "preventedByResistance", label: "...by resistance" },
    { key: "preventedByImmunity", label: "...by immunity" },
    { key: "preventedByTempHP", label: "...by temporary HP" },
    { key: "preventedByDebuffs", label: "...by debuffs on the attacker" },
    { key: "addedByWeakness", label: "Extra damage from weakness" },
];

const sideLabel = (side) => (side === "hero" ? "hero" : side === "foe" ? "foe" : "unplaced");

/*
    Sections of rows for a set of columns already ordered baseline first.

    Every cell is the figure rescaled for `view`, or null where that view cannot express it (a
    percentage of a round count means nothing), which the caller shows as a dash rather than a number
    nobody can interpret.
*/
export function buildComparisonTable(columns = [], view = "total") {
    const cells = (read, kind) => columns.map(b => ({
        battleId: b.id,
        value: rescaleMetric(read(b), view, b.summary, kind),
    }));

    const conditionNames = [...new Set(columns.flatMap(b => Object.keys(b.summary.byCondition)))];
    const actors = actorRows(columns, columns[0]?.id);

    return [
        {
            title: "Results",
            rows: METRICS.map(m => ({
                key: m.key,
                label: m.label,
                cells: cells(b => b.summary[m.key] ?? 0, m.kind),
            })),
        },
        {
            title: "Damage removed from the fight",
            rows: PREVENTED_METRICS.map(m => ({
                key: m.key,
                label: m.label,
                indent: m.label.startsWith("..."),
                cells: cells(b => b.summary[m.key] ?? 0, "plain"),
            })),
        },
        {
            title: "Damage added per condition",
            rows: conditionNames.map(name => ({
                key: `condition:${name}`,
                label: name,
                indent: true,
                cells: cells(b => b.summary.byCondition[name] ?? 0, "damage"),
            })),
        },
        {
            title: "Damage dealt per actor",
            rows: actors.map(a => ({
                key: a.key,
                label: a.name,
                note: sideLabel(a.side),
                indent: true,
                cells: cells(b => a.damageByBattle[b.id] ?? 0, "damage"),
            })),
        },
    ].filter(section => section.rows.length > 0);
}
