import type { CombatStats } from "../types/stats.ts";

type HitPoints = Partial<Pick<CombatStats, "currentHealth" | "tempHP">>;

/*
    PF2e temporary Hit Points: damage depletes temp HP before real HP, and temp HP from a new source
    does not stack, the higher pool stands.
*/

//Applies `amount` of damage to a stats object's pools (temp HP first, then currentHealth).
//Returns the post-damage { tempHP, currentHealth } (currentHealth floored at 0); does not mutate.
export function applyDamageToPools(stats: HitPoints | undefined, amount: number) {
    const dmg = Math.max(0, amount ?? 0);
    const startTemp = Math.max(0, stats?.tempHP ?? 0);
    const absorbed = Math.min(startTemp, dmg);
    const tempHP = startTemp - absorbed;
    const currentHealth = Math.max(0, (stats?.currentHealth ?? 0) - (dmg - absorbed));
    return { tempHP, currentHealth };
}

//How much of `amount` temp HP would soak up. Kept separate from applyDamageToPools because callers
//spread that function's result straight into a stats object, so it must return stats keys only.
export function tempHPAbsorbed(stats: HitPoints | undefined, amount: number): number {
    return Math.min(Math.max(0, stats?.tempHP ?? 0), Math.max(0, amount ?? 0));
}

//Grants `value` temp HP, keeping the higher of the existing pool and the new value (PF2e: no stack).
//Returns a new stats object.
export function grantTempHP<Stats extends HitPoints>(stats: Stats, value: number) {
    return { ...stats, tempHP: Math.max(stats?.tempHP ?? 0, Math.max(0, value ?? 0)) };
}
