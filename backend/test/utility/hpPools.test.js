import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDamageToPools, tempHPAbsorbed, grantTempHP } from "../../utility/hpPools.ts";

test("applyDamageToPools: takes damage off health when there is no temporary pool", () => {
    assert.deepEqual(applyDamageToPools({ tempHP: 0, currentHealth: 30 }, 12), { tempHP: 0, currentHealth: 18 });
});

test("applyDamageToPools: spends the temporary pool first, then health", () => {
    assert.deepEqual(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, 12), { tempHP: 0, currentHealth: 23 });
});

test("applyDamageToPools: a pool larger than the hit leaves health untouched", () => {
    assert.deepEqual(applyDamageToPools({ tempHP: 20, currentHealth: 30 }, 12), { tempHP: 8, currentHealth: 30 });
});

test("applyDamageToPools: floors health at zero rather than going negative", () => {
    assert.deepEqual(applyDamageToPools({ tempHP: 0, currentHealth: 5 }, 40), { tempHP: 0, currentHealth: 0 });
});

test("applyDamageToPools: treats a missing or negative amount as no damage", () => {
    assert.deepEqual(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, 0), { tempHP: 5, currentHealth: 30 });
    assert.deepEqual(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, -8), { tempHP: 5, currentHealth: 30 });
    assert.deepEqual(applyDamageToPools({ tempHP: 5, currentHealth: 30 }, null), { tempHP: 5, currentHealth: 30 });
});

test("applyDamageToPools: reads absent stats as empty pools instead of throwing", () => {
    assert.deepEqual(applyDamageToPools(undefined, 10), { tempHP: 0, currentHealth: 0 });
    assert.deepEqual(applyDamageToPools({ currentHealth: 10 }, 4), { tempHP: 0, currentHealth: 6 });
});

test("applyDamageToPools: returns only pool keys, since callers spread it into a stats object", () => {
    //Anything else here would overwrite unrelated stats on the way through
    assert.deepEqual(Object.keys(applyDamageToPools({ tempHP: 1, currentHealth: 2, maxHealth: 40 }, 1)).sort(), ["currentHealth", "tempHP"]);
});

test("applyDamageToPools: does not mutate the stats it was given", () => {
    const stats = { tempHP: 5, currentHealth: 30 };
    applyDamageToPools(stats, 12);
    assert.deepEqual(stats, { tempHP: 5, currentHealth: 30 });
});

test("tempHPAbsorbed: reports what the pool could soak, never more than the hit", () => {
    assert.equal(tempHPAbsorbed({ tempHP: 10, currentHealth: 30 }, 4), 4);
    assert.equal(tempHPAbsorbed({ tempHP: 3, currentHealth: 30 }, 12), 3);
});

test("tempHPAbsorbed: is zero with no pool, no damage, or no stats at all", () => {
    assert.equal(tempHPAbsorbed({ currentHealth: 30 }, 12), 0);
    assert.equal(tempHPAbsorbed({ tempHP: 5 }, -3), 0);
    assert.equal(tempHPAbsorbed(null, 5), 0);
});

test("tempHPAbsorbed: always matches what applyDamageToPools actually took off the pool", () => {
    //The recap reports one and the battle applies the other, so they must never disagree
    [0, 1, 3, 7, 12, 40].forEach(dmg => {
        const stats = { tempHP: 7, currentHealth: 30 };
        assert.equal(tempHPAbsorbed(stats, dmg), stats.tempHP - applyDamageToPools(stats, dmg).tempHP);
    });
});

test("grantTempHP: keeps the larger of the existing pool and the new grant", () => {
    assert.equal(grantTempHP({ tempHP: 8, currentHealth: 30 }, 5).tempHP, 8);
    assert.equal(grantTempHP({ tempHP: 8, currentHealth: 30 }, 12).tempHP, 12);
});

test("grantTempHP: carries the rest of the stats through untouched", () => {
    assert.deepEqual(grantTempHP({ tempHP: 0, currentHealth: 30, maxHealth: 40 }, 6), { tempHP: 6, currentHealth: 30, maxHealth: 40 });
});

test("grantTempHP: treats a missing or negative grant as nothing", () => {
    assert.equal(grantTempHP({ tempHP: 4, currentHealth: 30 }, -5).tempHP, 4);
    assert.equal(grantTempHP({ tempHP: 4, currentHealth: 30 }, null).tempHP, 4);
    assert.equal(grantTempHP(undefined, 6).tempHP, 6);
});
