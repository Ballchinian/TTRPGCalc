import type { CombatStats } from "../types/stats.ts";

type HitPoints = Partial<Pick<CombatStats, "currentHealth" | "tempHP">>;

export function applyDamageToPools(stats: HitPoints | undefined, amount: number) {
    const dmg = Math.max(0, amount ?? 0);
    const startTemp = Math.max(0, stats?.tempHP ?? 0);
    const absorbed = Math.min(startTemp, dmg);
    const tempHP = startTemp - absorbed;
    const currentHealth = Math.max(0, (stats?.currentHealth ?? 0) - (dmg - absorbed));
    return { tempHP, currentHealth };
}

//PF2e: temporary Hit Points from two sources do not stack, the higher pool stands
export function grantTempHP<Stats extends HitPoints>(stats: Stats, value: number) {
    return { ...stats, tempHP: Math.max(stats?.tempHP ?? 0, Math.max(0, value ?? 0)) };
}
