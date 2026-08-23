import { describe, test, expect } from "vitest";
import {
    castCost, createResourcePool, poolIsEmpty, remainingFor, canAfford,
    spendResource, refillPool, slotRanks, costLabel,
} from "./resources";

/*
    "Was that worth the slot" is only answerable if the slot was actually taken off the sheet, and only
    fair if a character who never recorded any slots is left alone. Both halves are load-bearing: an
    over-eager pool would block a fighter from swinging, and a lazy one would report a free lunch.
*/

const spell = (overrides = {}) => ({ category: "spell", rank: 3, traits: [], ...overrides });
const pool = () => createResourcePool({ focusPoints: 2, spellSlots: [{ rank: 1, slots: 3 }, { rank: 3, slots: 2 }] });

describe("what a cast costs", () => {
    test("a ranked spell costs a slot at the rank it was cast at, not the one it is written at", () => {
        expect(castCost(spell(), 5)).toEqual({ kind: "slot", rank: 5 });
        expect(castCost(spell(), undefined)).toEqual({ kind: "slot", rank: 3 });
    });

    test("a focus spell costs a focus point even though it has a rank", () => {
        expect(castCost(spell({ traits: [{ name: "focus" }] }), 4)).toEqual({ kind: "focus" });
    });

    test("a cantrip costs nothing however often it is thrown", () => {
        expect(castCost(spell({ rank: 0 }), 5)).toBeNull();
    });

    test("a weapon costs nothing from the spell pools", () => {
        expect(castCost({ category: "weapon", rank: 3 }, 3)).toBeNull();
    });
});

describe("the pool a fight starts with", () => {
    test("starts full, and only holds the ranks the sheet recorded", () => {
        const p = pool();
        expect(p.focus).toEqual({ max: 2, current: 2 });
        expect(slotRanks(p)).toEqual([1, 3]);
        expect(p.slots[3]).toEqual({ max: 2, current: 2 });
    });

    test("a rank recorded as zero is left out rather than stored as an empty pool", () => {
        const p = createResourcePool({ spellSlots: [{ rank: 2, slots: 0 }] });
        expect(slotRanks(p)).toEqual([]);
    });

    test("a character with nothing recorded has an empty pool", () => {
        expect(poolIsEmpty(createResourcePool(undefined))).toBe(true);
        expect(poolIsEmpty(createResourcePool({ focusPoints: 1 }))).toBe(false);
    });
});

describe("spending and being blocked", () => {
    test("a cast takes one off the rank it used", () => {
        const after = spendResource(pool(), { kind: "slot", rank: 3 });
        expect(after.slots[3].current).toBe(1);
        expect(after.slots[1].current, "other ranks are untouched").toBe(3);
        expect(after.focus.current).toBe(2);
    });

    test("a focus spell takes a focus point", () => {
        expect(spendResource(pool(), { kind: "focus" }).focus.current).toBe(1);
    });

    test("spending never goes below zero, and the last one blocks the next", () => {
        let p = createResourcePool({ spellSlots: [{ rank: 1, slots: 1 }] });
        p = spendResource(p, { kind: "slot", rank: 1 });
        expect(remainingFor(p, { kind: "slot", rank: 1 })).toBe(0);
        expect(canAfford(p, { kind: "slot", rank: 1 })).toBe(false);
        expect(spendResource(p, { kind: "slot", rank: 1 }).slots[1].current).toBe(0);
    });

    test("a rank nobody recorded is never tracked and never blocks", () => {
        const p = pool();
        expect(remainingFor(p, { kind: "slot", rank: 7 })).toBeNull();
        expect(canAfford(p, { kind: "slot", rank: 7 })).toBe(true);
        expect(spendResource(p, { kind: "slot", rank: 7 })).toBe(p, "nothing to take, so nothing changes");
    });

    test("a character with no focus points is not stopped from casting a focus spell", () => {
        const p = createResourcePool({ spellSlots: [{ rank: 1, slots: 1 }] });
        expect(canAfford(p, { kind: "focus" })).toBe(true);
    });

    test("spending does not mutate the pool it was given", () => {
        const p = pool();
        spendResource(p, { kind: "slot", rank: 1 });
        expect(p.slots[1].current).toBe(3);
    });
});

test("refillPool: puts everything back to full", () => {
    let p = pool();
    p = spendResource(spendResource(p, { kind: "focus" }), { kind: "slot", rank: 1 });
    const rested = refillPool(p);
    expect(rested.focus.current).toBe(2);
    expect(rested.slots[1].current).toBe(3);
    expect(rested.slots[3].current).toBe(2);
});

test("costLabel: names the cost the way a player reads it", () => {
    expect(costLabel({ kind: "focus" })).toBe("focus point");
    expect(costLabel({ kind: "slot", rank: 4 })).toBe("rank 4 slot");
    expect(costLabel(null)).toBeNull();
});

/*
    The backend keeps a copy of this file, because a loop cannot reach the frontend and the frontend
    cannot wait on a round trip to grey out a spell. Two copies of a rule is the drift the whole plan
    mode design is trying to avoid, so the copies are held together here rather than by discipline:
    every function is run on both sides over the same cases and has to answer the same way.
*/
describe("parity with the backend's copy", () => {
    const spell = (overrides = {}) => ({ name: "Fireball", category: "spell", rank: 3, traits: [], ...overrides });
    const focusSpell = spell({ name: "Lay on Hands", traits: [{ name: "focus" }] });
    const cantrip = spell({ name: "Ray of Frost", rank: 0 });
    const pools = [
        undefined,
        createResourcePool({}),
        createResourcePool({ focusPoints: 2, spellSlots: [{ rank: 1, slots: 3 }, { rank: 3, slots: 1 }] }),
        createResourcePool({ focusPoints: 0, spellSlots: [{ rank: 3, slots: 1 }] }),
    ];
    const costs = [
        { kind: "focus" },
        { kind: "slot", rank: 1 },
        { kind: "slot", rank: 3 },
        { kind: "slot", rank: 9 },
        null,
    ];

    test("castCost agrees on every kind of spell", async () => {
        const backend = await import("../../../backend/utility/resources.js");
        for (const action of [spell(), focusSpell, cantrip, { name: "Rapier", category: "weapon" }]) {
            for (const rank of [undefined, 1, 5]) {
                expect(castCost(action, rank), `${action.name} at ${rank}`)
                    .toEqual(backend.castCost(action, rank));
            }
        }
    });

    test("what a pool has left, whether it can pay, and what it looks like after, all agree", async () => {
        const backend = await import("../../../backend/utility/resources.js");
        for (const pool of pools) {
            for (const cost of costs) {
                const where = `${JSON.stringify(pool)} / ${JSON.stringify(cost)}`;
                expect(remainingFor(pool, cost), where).toEqual(backend.remainingFor(pool, cost));
                expect(canAfford(pool, cost), where).toEqual(backend.canAfford(pool, cost));
                expect(spendResource(pool, cost), where).toEqual(backend.spendResource(pool, cost));
            }
            expect(poolIsEmpty(pool)).toEqual(backend.poolIsEmpty(pool));
            expect(refillPool(pool)).toEqual(backend.refillPool(pool));
            expect(slotRanks(pool)).toEqual(backend.slotRanks(pool));
        }
        for (const cost of costs) expect(costLabel(cost)).toEqual(backend.costLabel(cost));
    });

    test("a pool built from the same sheet is the same pool", async () => {
        const backend = await import("../../../backend/utility/resources.js");
        const sheet = { focusPoints: 3, spellSlots: [{ rank: 1, slots: 4 }, { rank: 2, slots: 0 }, { rank: 11, slots: 2 }] };
        expect(createResourcePool(sheet)).toEqual(backend.createResourcePool(sheet));
    });
});
