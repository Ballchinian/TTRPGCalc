import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createBattleCharacter, foldResilientSaves, combatantsFor } from "../../../modules/encounter/combatant.js";
import { normaliseScenario } from "../../../modules/encounter/scenario.js";

/*
    The sheet becoming a creature. What is worth pinning is the half that a run depends on and live
    play never noticed: the ids, which have to come from the scenario rather than the clock, and the
    slot, which is what a class comparison pairs on.
*/

const sheet = (overrides = {}) => ({
    _id: "c1",
    characterName: "Valeros",
    level: 4,
    stats: {
        attributes: { ac: 21, dc: 20, hp: 60, str: 4, strHit: 14, dexHit: 12 },
        saves: { fortitude: 11, reflex: 9, will: 8 },
        perception: 10,
    },
    resistances: [], weaknesses: [], immunities: [],
    classOption: null,
    ...overrides,
});

describe("what a sheet becomes", () => {
    test("hit points start full, from the sheet's own total", () => {
        const c = createBattleCharacter(sheet(), "hero", "Valeros");
        assert.equal(c.stats.maxHealth, 60);
        assert.equal(c.stats.currentHealth, 60);
    });

    test("a character saved before the level field reads as level 1, not level 0", () => {
        const { level, ...rest } = sheet();
        void level;
        assert.equal(createBattleCharacter(rest, "hero", "x").level, 1);
    });

    test("a character with no stats degrades to zero hit points rather than crashing", () => {
        const c = createBattleCharacter({ _id: "c9", characterName: "Half a sheet" }, "foe", "Half a sheet");
        assert.equal(c.stats.maxHealth, 0);
    });

    test("the resilient rune is folded into the saves, because that is what the resolver reads", () => {
        const c = createBattleCharacter(sheet({
            stats: { ...sheet().stats, attributes: { ...sheet().stats.attributes, resilient: 2 } },
        }), "hero", "Valeros");
        assert.equal(c.stats.saves.fortitude, 13);
        assert.equal(c.stats.saves.will, 10);
    });

    test("folding is not idempotent, so it is done once from the stored stats", () => {
        const base = { attributes: { resilient: 2 }, saves: { fortitude: 11, reflex: 9, will: 8 } };
        assert.equal(foldResilientSaves(base).saves.fortitude, 13);
        assert.equal(foldResilientSaves(foldResilientSaves(base)).saves.fortitude, 15);
    });
});

describe("everyone in a scenario", () => {
    const scenario = normaliseScenario({
        name: "one on one",
        heroes: [{ id: "striker", label: "melee striker", characterId: "c1", critSpec: true }],
        foes: [{ id: "foe-1", characterId: "c2" }],
    });
    const charactersById = { c1: sheet(), c2: sheet({ _id: "c2", characterName: "Ogre" }) };

    test("a creature is addressed by its slot, which is what a comparison holds still", () => {
        const { combatants } = combatantsFor({ scenario, charactersById });
        assert.deepEqual(combatants.map(c => c.id), ["striker", "foe-1"]);
        assert.deepEqual(combatants.map(c => c.slotId), ["striker", "foe-1"]);
    });

    test("the sides come from which list the slot was in, not from anything on the sheet", () => {
        const { combatants } = combatantsFor({ scenario, charactersById });
        assert.deepEqual(combatants.map(c => c.side), ["hero", "foe"]);
    });

    test("two occupants of the same slot share an id, so their runs line up", () => {
        const asFighter = combatantsFor({ scenario, charactersById }).combatants[0];
        const asSwash = combatantsFor({
            scenario, charactersById: { ...charactersById, c1: sheet({ characterName: "Amiri" }) },
        }).combatants[0];
        assert.equal(asSwash.id, asFighter.id);
        assert.notEqual(asSwash.name, asFighter.name);
    });

    test("nothing is named off the clock, so the same scenario builds the same creatures twice", () => {
        const a = combatantsFor({ scenario, charactersById }).combatants;
        const b = combatantsFor({ scenario, charactersById }).combatants;
        assert.deepEqual(b, a);
    });

    test("crit spec is declared on the slot, because nothing on the sheet records it", () => {
        const { combatants } = combatantsFor({ scenario, charactersById });
        assert.equal(combatants[0].critSpec, true);
        assert.equal(combatants[1].critSpec, false);
    });

    test("a slot with no character is named rather than quietly left out of the fight", () => {
        const { combatants, missing } = combatantsFor({ scenario, charactersById: { c1: sheet() } });
        assert.deepEqual(missing, ["foe-1"]);
        assert.equal(combatants.length, 1);
    });
});
