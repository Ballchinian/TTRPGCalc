import { test } from "node:test";
import assert from "node:assert/strict";
import { DAMAGE_TYPES } from "../../data/damageTypes.ts";

test("the damage types offered are the ones in Player Core", () => {
    const playerCore = [
        "Acid", "Bleed", "Bludgeoning", "Cold", "Electricity", "Fire", "Force", "Mental", "Piercing",
        "Poison", "Slashing", "Sonic", "Spirit", "Vitality", "Void",
    ];
    assert.deepEqual([...DAMAGE_TYPES].sort(), playerCore);
});
