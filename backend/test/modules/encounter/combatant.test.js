import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createBattleCharacter, foldResilientSaves } from "../../../modules/encounter/combatant.ts";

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
