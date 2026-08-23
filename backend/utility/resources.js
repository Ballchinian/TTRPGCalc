/*
    What a cast spends and what is left of it. The question this answers is "was that worth the slot",
    so the pool has to be per rank rather than a single count: spending a 5th-rank slot on a spell
    written at 1st is a different decision from spending the 1st.

    Tracking is opt in. A character with nothing recorded has an empty pool, and an empty pool never
    stops anyone from casting, because most fights run without anyone caring about the resource.

    Mirrored on the frontend in frontend/src/utils/resources.js, which is where the character card and
    the action panel read it. The copy exists because a loop cannot reach the frontend and the frontend
    cannot wait on a round trip to grey out a spell. test/utility/resources.test.js runs both copies
    over the same cases and fails if they ever answer differently.
*/

export const FOCUS = "focus";
export const SLOT = "slot";

//Highest rank a slot can sit at
export const MAX_RANK = 10;

const traitNames = (action) => (action?.traits ?? []).map(t => t.name ?? t);

/*
    What one cast costs, or null when it costs nothing trackable. Focus first: a focus spell has a
    rank but is never cast from a slot. A cantrip (rank 0) is free however often it is thrown.
*/
export function castCost(action, castRank) {
    if (action?.category !== "spell") return null;
    if (traitNames(action).includes(FOCUS)) return { kind: FOCUS };
    const rank = castRank ?? action.rank ?? 1;
    if (!action.rank) return null;
    return { kind: SLOT, rank };
}

//The battle-time pool a stored character starts the fight with
export function createResourcePool(resources) {
    const focusMax = resources?.focusPoints ?? 0;
    const slots = {};
    (resources?.spellSlots ?? []).forEach(({ rank, slots: count }) => {
        if (rank >= 1 && rank <= MAX_RANK && count > 0) slots[rank] = { max: count, current: count };
    });
    return { focus: { max: focusMax, current: focusMax }, slots };
}

//True when nothing was recorded for this character, so nothing should be spent or blocked
export const poolIsEmpty = (pool) =>
    !pool || ((pool.focus?.max ?? 0) === 0 && Object.keys(pool.slots ?? {}).length === 0);

//How many of the thing the cost asks for are left, or null when that pool is not tracked
export function remainingFor(pool, cost) {
    if (!pool || !cost) return null;
    if (cost.kind === FOCUS) return pool.focus?.max > 0 ? pool.focus.current : null;
    const slot = pool.slots?.[cost.rank];
    return slot ? slot.current : null;
}

//True when the cast is affordable, which an untracked pool always is
export function canAfford(pool, cost) {
    const left = remainingFor(pool, cost);
    return left === null || left > 0;
}

//The pool one cast later. Untracked pools and free casts hand back the same pool.
export function spendResource(pool, cost) {
    const left = remainingFor(pool, cost);
    if (left === null || left <= 0) return pool;
    if (cost.kind === FOCUS) {
        return { ...pool, focus: { ...pool.focus, current: left - 1 } };
    }
    return { ...pool, slots: { ...pool.slots, [cost.rank]: { ...pool.slots[cost.rank], current: left - 1 } } };
}

//Everything back to full, which is what a night's rest or a fresh run of the same fight is
export function refillPool(pool) {
    if (!pool) return pool;
    return {
        focus: { ...pool.focus, current: pool.focus?.max ?? 0 },
        slots: Object.fromEntries(
            Object.entries(pool.slots ?? {}).map(([rank, s]) => [rank, { ...s, current: s.max }])
        ),
    };
}

//Ranks held, low to high, for anything that lists the pool
export const slotRanks = (pool) =>
    Object.keys(pool?.slots ?? {}).map(Number).sort((a, b) => a - b);

//What the cost is called where a player reads it
export const costLabel = (cost) =>
    cost?.kind === FOCUS ? "focus point" : cost ? `rank ${cost.rank} slot` : null;
