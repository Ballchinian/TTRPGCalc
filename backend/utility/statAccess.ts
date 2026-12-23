import type { CharacterStats } from "../types/stats.ts";

/*
    Character stats are namespaced (Foundry-aligned): { attributes, saves, perception, skills }.
    Resolution code refers to a stat by its flat name ("ac", "fortitude", "athletics"), and names are
    unique across groups, so a search is unambiguous. Runtime HP (currentHealth/maxHealth) and
    perception live at the top level.
*/

const STAT_GROUPS = ["attributes", "saves", "skills"] as const;

type FlatStats = Record<string, number | undefined>;

//Reads a stat by flat name from any namespace (or the top level).
export function getStat(stats: CharacterStats | null | undefined, name: string): number | undefined {
    if (!stats) return undefined;
    for (const group of STAT_GROUPS) {
        const values: FlatStats | undefined = stats[group];
        if (values && name in values) return values[name];
    }
    return (stats as FlatStats)[name];
}

//Adds delta to a stat in place, in whichever namespace holds it. No-op if the stat doesn't exist.
export function addToStat(stats: CharacterStats, name: string, delta: number): void {
    for (const group of STAT_GROUPS) {
        const values: FlatStats | undefined = stats[group];
        if (values && name in values) {
            values[name] = (values[name] ?? 0) + delta;
            return;
        }
    }
    const topLevel = stats as FlatStats;
    if (name in topLevel) topLevel[name] = (topLevel[name] ?? 0) + delta;
}
