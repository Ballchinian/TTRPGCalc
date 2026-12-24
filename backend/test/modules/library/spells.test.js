import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { formatAction } from "../../../modules/resolveActionHelper/formatAction.ts";
import { actionCostOf } from "../../../modules/encounter/legality.ts";
import { actor, target } from "../resolveActionHelper/resolveActionHelper/fixtures.js";
import { spell, play, averages, averagesOf, damageTypes, sturdy, loaded } from "./fixtures.js";

//A die averages half its faces plus a half: d4 2.5, d6 3.5, d10 5.5, d12 6.5
//Averages run critical success, success, failure, critical failure, named for whoever rolls

describe("promise 5: a cantrip follows the caster's level", () => {
    const PUBLISHED = [
        ["Electric Arc", 1, "2d4", [0, 2.5, 5, 10]],
        ["Electric Arc", 4, "3d4", [0, 3.75, 7.5, 15]],
        ["Electric Arc", 5, "4d4", [0, 5, 10, 20]],
        ["Void Warp", 1, "2d4", [0, 2.5, 5, 10]],
        ["Void Warp", 9, "6d4", [0, 7.5, 15, 30]],
        ["Telekinetic Projectile", 1, "2d6", [14, 7, 0, 0]],
        ["Telekinetic Projectile", 3, "3d6", [21, 10.5, 0, 0]],
        ["Divine Lance", 1, "2d4", [10, 5, 0, 0]],
        ["Divine Lance", 7, "5d4", [25, 12.5, 0, 0]],
    ];
    for (const [name, level, dice, expected] of PUBLISHED) {
        test(`${name} from a level ${level} caster deals ${dice}`, () => {
            assert.deepEqual(averages(spell(name), { level }), expected);
        });
    }
});

describe("promise 5: a ranked spell grows from its own rank", () => {
    const PUBLISHED = [
        ["Fear", 1, "nothing", [0, 0, 0, 0]],
        ["Breathe Fire", 1, "2d6", [0, 3.5, 7, 14]],
        ["Breathe Fire", 2, "4d6", [0, 7, 14, 28]],
        ["Breathe Fire", 4, "8d6", [0, 14, 28, 56]],
        ["Noise Blast", 2, "2d10", [0, 5.5, 11, 22]],
        ["Noise Blast", 3, "3d10", [0, 8.25, 16.5, 33]],
        ["Fireball", 3, "6d6", [0, 10.5, 21, 42]],
        ["Fireball", 5, "10d6", [0, 17.5, 35, 70]],
        ["Lightning Bolt", 3, "4d12", [0, 13, 26, 52]],
        ["Lightning Bolt", 4, "5d12", [0, 16.25, 32.5, 65]],
    ];
    for (const [name, castRank, dice, expected] of PUBLISHED) {
        test(`${name} at rank ${castRank} deals ${dice}`, () => {
            assert.deepEqual(averages(spell(name), { castRank }), expected);
        });
    }
});

describe("promise 5: spells that roll nothing to land", () => {
    const changeInHealth = (name, castRank, share) =>
        play(spell(name), { mode: "luck", castRank, rng: loaded(1, share) }).updatedTargetCharacters[0].stats.currentHealth - 500;

    const PUBLISHED = [
        ["Force Barrage", 1, "3d4+3", [-6, -15]],
        ["Force Barrage", 2, "3d4+3", [-6, -15]],
        ["Force Barrage", 3, "6d4+6", [-12, -30]],
        ["Force Barrage", 4, "6d4+6", [-12, -30]],
        ["Force Barrage", 5, "9d4+9", [-18, -45]],
        ["Heal", 1, "1d8+8", [9, 16]],
        ["Heal", 2, "2d8+16", [18, 32]],
        ["Heal", 4, "4d8+32", [36, 64]],
    ];
    for (const [name, castRank, dice, lowestAndHighest] of PUBLISHED) {
        test(`${name} at rank ${castRank} is ${dice}`, () => {
            assert.equal(play(spell(name), { castRank }).pendingOutcomes, null);
            assert.deepEqual([0, 0.999].map(share => changeInHealth(name, castRank, share)), lowestAndHighest);
        });
    }

    test("Force Barrage deals force damage", () => {
        const immune = sturdy({ immunities: ["force"] });
        const { exactDamageByTarget } = play(spell("Force Barrage"), { mode: "avg", targets: [immune] });
        assert.deepEqual(exactDamageByTarget, {});
    });
});

describe("promise 5: what each spell leaves behind", () => {
    //Against DC 24 with Will +13 or Fortitude +11, these faces land on each degree
    const FACES = { criticalSuccess: 20, success: 15, failure: 5, criticalFailure: 1 };
    const leftBy = (name, degree) =>
        play(spell(name), { mode: "luck", castRank: 1, rng: loaded(FACES[degree]) }).updatedTargetCharacters[0].effects;

    const untilCasterActs = "startOfNextTurn";
    const PUBLISHED = [
        ["Fear", "criticalSuccess", []],
        ["Fear", "success", [["frightened", 1, "decrement"]]],
        ["Fear", "failure", [["frightened", 2, "decrement"]]],
        ["Fear", "criticalFailure", [["fleeing", 1, untilCasterActs], ["frightened", 3, "decrement"]]],
        ["Void Warp", "failure", []],
        ["Void Warp", "criticalFailure", [["enfeebled", 1, untilCasterActs]]],
        ["Noise Blast", "success", []],
        ["Noise Blast", "failure", [["deafened", 1, untilCasterActs]]],
    ];
    for (const [name, degree, expected] of PUBLISHED) {
        test(`${name}, ${degree}: ${expected.map(([slug, value]) => `${slug} ${value}`).join(" and ") || "nothing"}`, () => {
            const left = leftBy(name, degree).map(({ slug, value, duration }) => [slug, value, duration.type]);
            assert.deepEqual(left.sort(), expected);
        });
    }

    test("Noise Blast, criticalFailure: deafened for 10 rounds and stunned 1", () => {
        const effects = leftBy("Noise Blast", "criticalFailure");
        assert.deepEqual(effects.map(e => [e.slug, e.value]).sort(), [["deafened", 1], ["stunned", 1]]);
        const { duration } = effects.find(e => e.slug === "deafened");
        assert.deepEqual([duration.type, duration.remaining], ["rounds", 10]);
    });

    test("Fear is cast at rank 1", () => {
        assert.equal(leftBy("Fear", "success")[0].counteract.rank, 1);
    });

    test("no other rolled spell leaves a condition", () => {
        for (const name of ["Electric Arc", "Telekinetic Projectile", "Divine Lance", "Breathe Fire", "Fireball", "Lightning Bolt"]) {
            const { resolvedOutcomes } = play(spell(name)).pendingOutcomes[0];
            assert.deepEqual(Object.values(resolvedOutcomes).flat().filter(e => e.type !== "damage"), [], name);
        }
    });
});

describe("promise 5: how each spell is cast", () => {
    //The target has Fortitude +11, Reflex +9, Will +13 and AC 22. The caster's DC is 24, so the spell attack is +14
    const ROLLED = [
        ["Fear", [13, 24], [], 0],
        ["Electric Arc", [9, 24], ["electricity"], 0],
        ["Telekinetic Projectile", [14, 22], ["bludgeoning"], 1],
        ["Divine Lance", [14, 22], ["spirit"], 1],
        ["Void Warp", [11, 24], ["void"], 0],
        ["Breathe Fire", [9, 24], ["fire"], 0],
        ["Noise Blast", [11, 24], ["sonic"], 0],
        ["Fireball", [9, 24], ["fire"], 0],
        ["Lightning Bolt", [9, 24], ["electricity"], 0],
    ];
    for (const [name, [modifier, dc], types, attacks] of ROLLED) {
        test(`${name} rolls +${modifier} against ${dc}, ${types[0] ?? "no"} damage, ${attacks ? "an attack" : "not an attack"}`, () => {
            const { rollModifier, targetDC } = formatAction("avg", actor(), [target()], { actionData: spell(name) }).entries[0];
            assert.deepEqual([rollModifier.value, targetDC.value], [modifier, dc]);
            assert.deepEqual(damageTypes(spell(name)), types);
            assert.equal(play(spell(name)).updatedActiveActor.mapAttacks, attacks);
        });
    }

    test("Force Barrage takes three actions and every other spell two", () => {
        const costOf = name => actionCostOf({ module: spell(name) });
        assert.equal(costOf("Force Barrage"), 3);
        for (const name of ["Heal", ...ROLLED.map(([rolled]) => rolled)]) assert.equal(costOf(name), 2, name);
    });

    test("Electric Arc deals its full damage to each of two targets", () => {
        const { pendingOutcomes } = play(spell("Electric Arc"), { targets: [sturdy(), sturdy({ id: "t2" })] });
        assert.deepEqual(pendingOutcomes.map(averagesOf), [[0, 2.5, 5, 10], [0, 2.5, 5, 10]]);
    });

    test("area spells are marked as areas, and spells at one creature are not", () => {
        const area = ["Breathe Fire", "Noise Blast", "Fireball", "Lightning Bolt"];
        const one = ["Fear", "Telekinetic Projectile", "Divine Lance", "Void Warp", "Force Barrage", "Heal"];
        for (const name of area) assert.equal(spell(name).targetType, "aoe", name);
        for (const name of one) assert.equal(spell(name).targetType, "single", name);
    });
});
