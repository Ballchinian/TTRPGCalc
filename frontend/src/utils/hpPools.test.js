import { describe, test, expect } from "vitest";
import { applyDamageToPools, tempHPAbsorbed, grantTempHP } from "./hpPools";
import * as backend from "../../../backend/utility/hpPools.js";

/*
    Temporary HP, and the parity check that keeps this copy honest. The same three helpers exist on
    the backend because both sides resolve damage (luck and avg on the server, choose on the client),
    and the two files are kept in step by hand. The last block here compares them across a grid of
    inputs, so a change made to one and not the other fails rather than quietly splitting the maths.
*/

describe("applyDamageToPools", () => {
    test("takes damage off health when there is no temporary pool", () => {
        expect(applyDamageToPools({ tempHP: 0, currentHealth: 30 }, 12)).toEqual({ tempHP: 0, currentHealth: 18 });
    });

    test("spends the temporary pool first, then health", () => {
        expect(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, 12)).toEqual({ tempHP: 0, currentHealth: 23 });
    });

    test("a pool larger than the hit leaves health untouched", () => {
        expect(applyDamageToPools({ tempHP: 20, currentHealth: 30 }, 12)).toEqual({ tempHP: 8, currentHealth: 30 });
    });

    test("floors health at zero rather than going negative", () => {
        expect(applyDamageToPools({ tempHP: 0, currentHealth: 5 }, 40)).toEqual({ tempHP: 0, currentHealth: 0 });
    });

    test("treats a missing or negative amount as no damage", () => {
        expect(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, 0)).toEqual({ tempHP: 5, currentHealth: 30 });
        expect(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, -8)).toEqual({ tempHP: 5, currentHealth: 30 });
        expect(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, null)).toEqual({ tempHP: 5, currentHealth: 30 });
    });

    test("reads absent stats as empty pools instead of throwing", () => {
        expect(applyDamageToPools(undefined, 10)).toEqual({ tempHP: 0, currentHealth: 0 });
        expect(applyDamageToPools({ currentHealth: 10 }, 4)).toEqual({ tempHP: 0, currentHealth: 6 });
    });

    test("returns only pool keys, since callers spread it into a stats object", () => {
        //Anything else here would overwrite unrelated stats on the way through
        expect(Object.keys(applyDamageToPools({ tempHP: 1, currentHealth: 2, maxHealth: 40 }, 1)).sort())
            .toEqual(["currentHealth", "tempHP"]);
    });

    test("does not mutate the stats it was given", () => {
        const stats = { tempHP: 5, currentHealth: 30 };
        applyDamageToPools(stats, 12);
        expect(stats).toEqual({ tempHP: 5, currentHealth: 30 });
    });
});

describe("tempHPAbsorbed", () => {
    test("reports what the pool could soak, never more than the hit", () => {
        expect(tempHPAbsorbed({ tempHP: 10, currentHealth: 30 }, 4)).toBe(4);
        expect(tempHPAbsorbed({ tempHP: 3, currentHealth: 30 }, 12)).toBe(3);
    });

    test("is zero with no pool, no damage, or no stats at all", () => {
        expect(tempHPAbsorbed({ currentHealth: 30 }, 12)).toBe(0);
        expect(tempHPAbsorbed({ tempHP: 5 }, -3)).toBe(0);
        expect(tempHPAbsorbed(null, 5)).toBe(0);
    });

    test("always matches what applyDamageToPools actually took off the pool", () => {
        //The recap reports one and the battle applies the other, so they must never disagree
        [0, 1, 3, 7, 12, 40].forEach(dmg => {
            const stats = { tempHP: 7, currentHealth: 30 };
            expect(tempHPAbsorbed(stats, dmg)).toBe(stats.tempHP - applyDamageToPools(stats, dmg).tempHP);
        });
    });
});

describe("grantTempHP", () => {
    test("keeps the larger of the existing pool and the new grant", () => {
        expect(grantTempHP({ tempHP: 8, currentHealth: 30 }, 5).tempHP).toBe(8);
        expect(grantTempHP({ tempHP: 8, currentHealth: 30 }, 12).tempHP).toBe(12);
    });

    test("carries the rest of the stats through untouched", () => {
        expect(grantTempHP({ tempHP: 0, currentHealth: 30, maxHealth: 40 }, 6))
            .toEqual({ tempHP: 6, currentHealth: 30, maxHealth: 40 });
    });

    test("treats a missing or negative grant as nothing", () => {
        expect(grantTempHP({ tempHP: 4, currentHealth: 30 }, -5).tempHP).toBe(4);
        expect(grantTempHP({ tempHP: 4, currentHealth: 30 }, null).tempHP).toBe(4);
        expect(grantTempHP(undefined, 6).tempHP).toBe(6);
    });
});

describe("parity with the backend copy", () => {
    const pools = [
        { tempHP: 0, currentHealth: 30 },
        { tempHP: 5, currentHealth: 30 },
        { tempHP: 20, currentHealth: 30 },
        { tempHP: 3, currentHealth: 2 },
        { currentHealth: 10 },
        {},
    ];
    const amounts = [-5, 0, 1, 3, 5, 12, 40];

    test("applyDamageToPools agrees on every combination", () => {
        pools.forEach(stats => amounts.forEach(amount => {
            expect(applyDamageToPools({ ...stats }, amount), `pool ${JSON.stringify(stats)} taking ${amount}`)
                .toEqual(backend.applyDamageToPools({ ...stats }, amount));
        }));
    });

    test("tempHPAbsorbed agrees on every combination", () => {
        pools.forEach(stats => amounts.forEach(amount => {
            expect(tempHPAbsorbed({ ...stats }, amount)).toBe(backend.tempHPAbsorbed({ ...stats }, amount));
        }));
    });

    test("grantTempHP agrees on every combination", () => {
        pools.forEach(stats => [-5, 0, 4, 8, 25].forEach(value => {
            expect(grantTempHP({ ...stats }, value)).toEqual(backend.grantTempHP({ ...stats }, value));
        }));
    });
});
