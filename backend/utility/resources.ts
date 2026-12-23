import type { ActionModule, Trait } from "../types/action.ts";

interface Pool {
    max: number;
    current: number;
}

export interface ResourcePool {
    focus: Pool;
    slots: Record<number, Pool>;
}

export interface StoredResources {
    focusPoints?: number;
    spellSlots?: { rank: number; slots: number }[];
}

export type CastCost = { kind: "focus" } | { kind: "slot"; rank: number };

type MaybePool = ResourcePool | null | undefined;
type MaybeCost = CastCost | null | undefined;
type Castable = Pick<ActionModule, "category" | "rank"> & { traits?: (Trait | string)[] };

export const FOCUS = "focus";
export const SLOT = "slot";

export const MAX_RANK = 10;

const traitNames = (action: Castable) => (action.traits ?? []).map(t => (typeof t === "string" ? t : t.name));

//PF2e: a focus spell has a rank but is never cast from a slot
export function castCost(action: Castable | null | undefined, castRank?: number | null): CastCost | null {
    if (action?.category !== "spell") return null;
    if (traitNames(action).includes(FOCUS)) return { kind: FOCUS };
    const rank = castRank ?? action.rank ?? 1;
    if (!action.rank) return null;
    return { kind: SLOT, rank };
}

export function createResourcePool(resources: StoredResources | null | undefined): ResourcePool {
    const focusMax = resources?.focusPoints ?? 0;
    const slots: ResourcePool["slots"] = {};
    (resources?.spellSlots ?? []).forEach(({ rank, slots: count }) => {
        if (rank >= 1 && rank <= MAX_RANK && count > 0) slots[rank] = { max: count, current: count };
    });
    return { focus: { max: focusMax, current: focusMax }, slots };
}

export const poolIsEmpty = (pool: MaybePool): boolean =>
    !pool || ((pool.focus?.max ?? 0) === 0 && Object.keys(pool.slots ?? {}).length === 0);

export function remainingFor(pool: MaybePool, cost: MaybeCost): number | null {
    if (!pool || !cost) return null;
    if (cost.kind === FOCUS) return pool.focus?.max > 0 ? pool.focus.current : null;
    const slot = pool.slots?.[cost.rank];
    return slot ? slot.current : null;
}

export function canAfford(pool: MaybePool, cost: MaybeCost): boolean {
    const left = remainingFor(pool, cost);
    return left === null || left > 0;
}

export function spendResource(pool: MaybePool, cost: MaybeCost): MaybePool {
    const left = remainingFor(pool, cost);
    if (!pool || !cost || left === null || left <= 0) return pool;
    if (cost.kind === FOCUS) {
        return { ...pool, focus: { ...pool.focus, current: left - 1 } };
    }
    const slot = pool.slots[cost.rank];
    return slot ? { ...pool, slots: { ...pool.slots, [cost.rank]: { ...slot, current: left - 1 } } } : pool;
}

export function refillPool(pool: MaybePool): MaybePool {
    if (!pool) return pool;
    return {
        focus: { ...pool.focus, current: pool.focus?.max ?? 0 },
        slots: Object.fromEntries(
            Object.entries(pool.slots ?? {}).map(([rank, s]) => [rank, { ...s, current: s.max }])
        ),
    };
}

export const slotRanks = (pool: MaybePool) =>
    Object.keys(pool?.slots ?? {}).map(Number).sort((a, b) => a - b);

export const costLabel = (cost: MaybeCost) =>
    cost?.kind === FOCUS ? "focus point" : cost ? `rank ${cost.rank} slot` : null;
