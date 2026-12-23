import { describe, expect, test } from "vitest";
import { actionsFor, catchesMany, newOption, readyOption, turnOrder, usualFor } from "./worthRequest";

const FEAR = { name: "Fear", rank: 1, targetType: "single" };
const FIREBALL = { name: "Fireball", rank: 3, targetType: "aoe" };
const SPARK = { name: "Spark", rank: 0, targetType: "single" };
const TRIP = { name: "Trip", targetType: "single" };
const RAGE = { name: "Rage", targetType: "self" };

const game = {
    session: { mage: { selectedSpells: ["Fear", "Deleted"], selectedWeapons: [] }, fighter: { selectedWeapons: ["Deleted", "Longsword"] } },
    allItems: { spells: [FEAR, FIREBALL, SPARK], weapons: [{ name: "Longsword", targetType: "single" }] },
    globalActions: { Trip: TRIP },
    featureActions: { Rage: RAGE },
};
const mage = { id: "h1", sourceID: "mage" };
const fighter = { id: "h2", sourceID: "fighter" };
const foes = [{ id: "f1" }, { id: "f2" }];
const fallen = { id: "f0", stats: { currentHealth: 0 } };

describe("what a hero can pick", () => {
    test("their own arsenal and the actions open to anyone, without anything deleted since", () => {
        expect(actionsFor(mage, game)).toEqual([{ type: "spell", name: "Fear" }, { type: "global_action", name: "Trip" }]);
    });

    test("a class feature only for the class that has it", () => {
        const barbarian = { ...mage, classOption: { feature: "barbarian" } };
        expect(actionsFor(barbarian, game).map(a => a.name)).toContain("Rage");
    });
});

describe("a newly picked option", () => {
    test("an area starts on every enemy, a single target on the first", () => {
        expect(newOption({ type: "spell", name: "Fireball" }, game, foes, 5).targetIds).toEqual(["f1", "f2"]);
        expect(newOption({ type: "spell", name: "Fear" }, game, foes, 5).targetIds).toEqual(["f1"]);
    });

    test("the fallen are passed over, unless nobody is left standing", () => {
        const targets = (name, enemies) => newOption({ type: "spell", name }, game, enemies, 5).targetIds;
        expect(targets("Fear", [fallen, ...foes])).toEqual(["f1"]);
        expect(targets("Fireball", [fallen, ...foes])).toEqual(["f1", "f2"]);
        expect(targets("Fear", [fallen])).toEqual(["f0"]);
    });

    test("a spell is cast at its own rank, a cantrip at half the caster's level rounded up", () => {
        expect(newOption({ type: "spell", name: "Fireball" }, game, foes, 9).castRank).toBe(3);
        expect(newOption({ type: "spell", name: "Spark" }, game, foes, 5).castRank).toBe(3);
    });

    test("any spell can catch several, since Fear does from 3rd rank, but a Trip cannot", () => {
        expect(catchesMany({ type: "spell", name: "Fear" }, FEAR)).toBe(true);
        expect(catchesMany({ type: "global_action", name: "Trip" }, TRIP)).toBe(false);
    });
});

describe("an option against the board as it is now", () => {
    const fear = { type: "spell", name: "Fear", targetIds: ["f1", "gone"] };

    test("a target that left the battle is dropped", () => {
        expect(readyOption(fear, foes, game).targetIds).toEqual(["f1"]);
    });

    test("it waits when nobody is left to hit or the spell is gone", () => {
        expect(readyOption({ ...fear, targetIds: ["gone"] }, foes, game)).toBeNull();
        expect(readyOption({ ...fear, name: "Deleted" }, foes, game)).toBeNull();
        expect(readyOption(null, foes, game)).toBeNull();
    });

    test("one aimed at the hero themselves needs no target", () => {
        expect(readyOption({ type: "global_action", name: "Rage", targetIds: [] }, foes, game)).not.toBeNull();
    });
});

describe("a usual turn", () => {
    const ask = (char, saved = {}) => usualFor(char, { ...game, saved, opponents: foes });

    test("two Strikes with the first weapon that still exists", () => {
        expect(ask(fighter)).toEqual({ type: "weapon", name: "Longsword", times: 2, targetId: "f1" });
    });

    test("starts on the first enemy still standing", () => {
        expect(usualFor(fighter, { ...game, saved: {}, opponents: [fallen, ...foes] }).targetId).toBe("f1");
    });

    test("nothing for a creature with no weapon", () => {
        expect(ask(mage)).toBeNull();
    });

    test("a choice is kept, and moves to the first enemy when its target has gone", () => {
        const saved = { h1: { type: "spell", name: "Spark", times: 1, targetId: "gone" } };
        expect(ask(mage, saved)).toEqual({ type: "spell", name: "Spark", times: 1, targetId: "f1" });
    });
});

describe("turn order", () => {
    const heroes = [mage, fighter];

    test("heroes then enemies when initiative is not rolled", () => {
        expect(turnOrder(heroes, foes, { order: [] })).toEqual({ order: ["h1", "h2", "f1", "f2"], isRolled: false });
    });

    test("rolled initiative, without the departed and with late arrivals last", () => {
        const initiative = { order: [{ id: "f1" }, { id: "gone" }, { id: "h2" }] };
        expect(turnOrder(heroes, foes, initiative)).toEqual({ order: ["f1", "h2", "h1", "f2"], isRolled: true });
    });
});
