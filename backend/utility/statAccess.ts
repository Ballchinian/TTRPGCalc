import type { CharacterStats } from "../types/stats.ts";

const STAT_GROUPS = ["attributes", "saves", "skills"] as const;

type FlatStats = Record<string, number | undefined>;

export function getStat(stats: CharacterStats | null | undefined, name: string): number | undefined {
    if (!stats) return undefined;
    for (const group of STAT_GROUPS) {
        const values: FlatStats | undefined = stats[group];
        if (values && name in values) return values[name];
    }
    return (stats as FlatStats)[name];
}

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
