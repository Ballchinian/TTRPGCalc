import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { hero, foe, burning, find, hpOf, roundEnd } from "./fixtures.js";

describe("persistent damage against resistance and weakness", () => {
    const burn = (overrides) => roundEnd([hero({ effects: [burning(5)], ...overrides }), foe()]).combatants;

    test("resistance to its type reduces it", () => {
        assert.equal(hpOf(burn({ resistances: [{ damageType: "fire", value: 2 }] }), "h1"), 37);
    });

    test("weakness to its type raises it", () => {
        assert.equal(hpOf(burn({ weaknesses: [{ damageType: "fire", value: 3 }] }), "h1"), 32);
    });

    test("weakness is added before resistance is taken off, clamping only at the end", () => {
        const char = hero({ effects: [burning(3)], resistances: [{ damageType: "fire", value: 5 }], weaknesses: [{ damageType: "fire", value: 4 }] });
        assert.equal(hpOf(roundEnd([char, foe()]).combatants, "h1"), 38);
    });

    test("an immune creature takes none of it", () => {
        assert.equal(hpOf(burn({ immunities: ["fire"] }), "h1"), 40);
    });

    test("temporary HP absorbs it before health does", () => {
        const char = hero({ effects: [burning(5)], stats: { currentHealth: 40, maxHealth: 40, tempHP: 3 } });
        const after = find(roundEnd([char, foe()]).combatants, "h1");
        assert.equal(after.stats.tempHP, 0);
        assert.equal(after.stats.currentHealth, 38);
    });

    test("two damage types both land in the same round", () => {
        const bleeding = { slug: "persistent bleed", value: 2, damageType: "bleed", duration: { type: "flatCheck" } };
        const char = hero({ effects: [burning(5), bleeding] });
        assert.equal(hpOf(roundEnd([char, foe()]).combatants, "h1"), 33);
    });

    test("health floors at zero", () => {
        const char = hero({ effects: [burning(50)], stats: { currentHealth: 10, maxHealth: 40, tempHP: 0 } });
        assert.equal(hpOf(roundEnd([char, foe()]).combatants, "h1"), 0);
    });
});
