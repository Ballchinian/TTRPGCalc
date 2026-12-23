import { test } from "node:test";
import assert from "node:assert/strict";
import { actor, target, strike, resolve, hpOf } from "./fixtures.js";

test("resolveActionHelper: choose mode changes nothing until an outcome is picked", () => {
    const result = resolve("choose", actor(), [target()], strike());
    assert.equal(hpOf(result), 60);
    assert.equal(result.pendingOutcomes.length, 1);
    assert.equal(result.pendingOutcomes[0].id, "t1");
    assert.equal(result.pendingOutcomes[0].side, "foe");
});

test("resolveActionHelper: the offered outcomes already account for the target's defences", () => {
    const resistant = target({ resistances: [{ damageType: "slashing", value: 3 }] });
    const result = resolve("choose", actor(), [resistant], strike());
    const { resolvedOutcomes } = result.pendingOutcomes[0];
    const damageOf = key => resolvedOutcomes[key].find(e => e.type === "damage").resolvedValue;
    //1d8+4 averages 8.5: a hit floors it to 8, a critical doubles it to 17 first
    assert.equal(damageOf("success"), 5);
    assert.equal(damageOf("criticalSuccess"), 14);
});

test("resolveActionHelper: luck mode lands somewhere the outcome table allows", () => {
    for (let i = 0; i < 200; i++) {
        const hp = hpOf(resolve("luck", actor(), [target()], strike()));
        assert.ok(hp === 60 || (hp >= 60 - 24 && hp <= 60 - 5), `unexpected health ${hp}`);
    }
});
