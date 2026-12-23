import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { useBattleStore } from "./battleStore";
import { character, effectNames, endRoundWith, fixRoll } from "./roundFixtures";

const realRandom = Math.random;
beforeEach(() => useBattleStore.setState({ persistCheckResults: [] }));
afterEach(() => { Math.random = realRandom; });

describe("persistent damage", () => {
    const burning = (value, extra = {}) => character({
        effects: [{ slug: "persistent fire", value, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }],
        ...extra,
    });

    test("lands at the end of the round", () => {
        fixRoll(1);
        expect(endRoundWith(burning(5)).char.stats.currentHealth).toBe(35);
    });

    test("is reduced by resistance to its damage type", () => {
        fixRoll(1);
        const resistant = burning(5, { resistances: [{ damageType: "fire", value: 2 }] });
        expect(endRoundWith(resistant).char.stats.currentHealth).toBe(37);
    });

    test("is raised by weakness to its damage type", () => {
        fixRoll(1);
        const weak = burning(5, { weaknesses: [{ damageType: "fire", value: 3 }] });
        expect(endRoundWith(weak).char.stats.currentHealth).toBe(32);
    });

    test("adds weakness before subtracting resistance, clamping only at the end", () => {
        //Matches applyDamageModifiers on the server; subtracting and clamping first would read 4 here
        fixRoll(1);
        const both = burning(3, {
            resistances: [{ damageType: "fire", value: 5 }],
            weaknesses: [{ damageType: "fire", value: 4 }],
        });
        expect(endRoundWith(both).char.stats.currentHealth).toBe(38);
    });

    test("does nothing to an immune target", () => {
        fixRoll(1);
        const immune = burning(5, { immunities: ["fire"] });
        expect(endRoundWith(immune).char.stats.currentHealth).toBe(40);
    });

    test("is absorbed by temporary HP before it reaches health", () => {
        fixRoll(1);
        const shielded = burning(5);
        shielded.stats.tempHP = 3;
        const { char } = endRoundWith(shielded);
        expect(char.stats.tempHP).toBe(0);
        expect(char.stats.currentHealth).toBe(38);
    });

    test("two damage types both land in the same round", () => {
        fixRoll(1);
        const doubleBurn = character({
            effects: [
                { slug: "persistent fire", value: 4, damageType: "fire", duration: { type: "flatCheck", dc: 15 } },
                { slug: "persistent bleed", value: 3, damageType: "bleed", duration: { type: "flatCheck", dc: 15 } },
            ],
        });
        expect(endRoundWith(doubleBurn).char.stats.currentHealth).toBe(33);
    });

    test("health floors at zero", () => {
        fixRoll(1);
        const dying = burning(50);
        dying.stats.currentHealth = 8;
        expect(endRoundWith(dying).char.stats.currentHealth).toBe(0);
    });

    test("none of it happens when automatic tracking is off", () => {
        const { char } = endRoundWith(burning(5), { autoDecrementConditions: false });
        expect(char.stats.currentHealth).toBe(40);
    });
});

describe("the recovery flat check", () => {
    const burning = () => character({
        effects: [{ slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }],
    });

    test("a passing check clears the condition, after its damage has landed", () => {
        fixRoll(20);
        const { char } = endRoundWith(burning());
        expect(char.stats.currentHealth, "the damage still happened this round").toBe(35);
        expect(effectNames(char)).toEqual([]);
    });

    test("a failing check leaves it burning", () => {
        fixRoll(1);
        const { char } = endRoundWith(burning());
        expect(effectNames(char)).toEqual(["persistent fire"]);
    });

    test("reports the check so the player can see what happened", () => {
        fixRoll(20);
        const { state } = endRoundWith(burning());
        expect(state.persistCheckResults).toHaveLength(1);
        expect(state.persistCheckResults[0]).toMatchObject({
            charName: "Goblin",
            effectName: "persistent fire",
            amount: 5,
            damageType: "fire",
            dc: 15,
            roll: 20,
            recovered: true,
        });
    });

    test("respects a custom recovery DC", () => {
        //A roll of 12 passes a DC 10 check but not the usual DC 15
        fixRoll(12);
        const easy = character({
            effects: [{ slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 10 } }],
        });
        expect(effectNames(endRoundWith(easy).char)).toEqual([]);

        fixRoll(12);
        const standard = character({
            effects: [{ slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }],
        });
        expect(effectNames(endRoundWith(standard).char)).toEqual(["persistent fire"]);
    });
});
