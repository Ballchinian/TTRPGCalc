import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { HEROES, FOES } from "../../../../data/dnd/creatures.ts";
import { SPELLS } from "../../../../data/dnd/spells.ts";

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];

//null marks a save whose number is missing from the extracted text
const STAT_BLOCKS = {
    bandit: {
        ac: 12, hp: 11, saves: [0, 1, 1, 0, 0, 0], attacks: 1, humanoid: true,
        weapons: { Scimitar: "melee +3 1d6 + 1", "Light Crossbow": "ranged +3 1d8 + 1" },
    },
    "bandit-captain": {
        ac: 15, hp: 52, saves: [4, 5, 2, 2, 2, 2], attacks: 2, humanoid: true,
        weapons: { Scimitar: "melee +5 1d6 + 3", Pistol: "ranged +5 1d10 + 3" },
    },
    ogre: {
        ac: 11, hp: 68, saves: [4, null, 3, null, null, null], attacks: 1, humanoid: false,
        weapons: { Greatclub: "melee +6 2d8 + 4", Javelin: "either +6 2d6 + 4" },
    },
    owlbear: {
        ac: 13, hp: 59, saves: [5, 1, 3, null, 1, null], attacks: 2, humanoid: false,
        weapons: { Rend: "melee +7 2d8 + 5" },
    },
    knight: {
        ac: 18, hp: 52, saves: [3, 0, 4, 0, 2, 2], attacks: 2, humanoid: true,
        weapons: { Greatsword: "melee +5 2d6 + 1d8 + 3", "Heavy Crossbow": "ranged +2 2d10 + 1d8 + 0" },
    },
    "warrior-veteran": {
        ac: 17, hp: 65, saves: [3, 1, 2, 0, 0, 0], attacks: 2, humanoid: true,
        weapons: { Greatsword: "melee +5 2d6 + 3", "Heavy Crossbow": "ranged +3 2d10 + 1" },
    },
    gladiator: {
        ac: 16, hp: 112, saves: [7, 5, 6, 0, 4, 2], attacks: 3, humanoid: true,
        weapons: { Spear: "either +7 2d6 + 4" },
    },
};

const written = ({ reach, toHit, dice, modifier }) =>
    `${reach} +${toHit} ${dice.map(d => `${d.count}d${d.sides}`).join(" + ")} + ${modifier}`;

const weaponOf = (creature, name) => creature.weapons.find(w => w.name === name);

describe("foes match their stat blocks", () => {
    test("every foe is there", () => {
        assert.deepEqual(Object.keys(FOES).sort(), Object.keys(STAT_BLOCKS).sort());
    });

    for (const [slug, block] of Object.entries(STAT_BLOCKS)) {
        test(`${slug}: AC, HP, number of attacks and whether it is humanoid`, () => {
            const { ac, hp, attacksPerTurn, humanoid } = FOES[slug];
            assert.deepEqual({ ac, hp, attacksPerTurn, humanoid },
                { ac: block.ac, hp: block.hp, attacksPerTurn: block.attacks, humanoid: block.humanoid });
        });

        test(`${slug}: saves`, () => {
            const listed = ABILITIES.map((ability, i) => block.saves[i] === null ? null : FOES[slug].saves[ability]);
            assert.deepEqual(listed, block.saves);
        });

        test(`${slug}: each listed weapon's reach, to-hit and dice`, () => {
            assert.ok(FOES[slug].weapons.length > 0);
            for (const weapon of FOES[slug].weapons) {
                const printed = block.weapons[weapon.name];
                assert.ok(printed, `${weapon.name} is not in the stat block`);
                assert.equal(written(weapon), printed.replace("either", weapon.reach), weapon.name);
            }
        });
    }
});

describe("heroes follow the rules for level 5", () => {
    test("the wizard, fighter and cleric are level 5", () => {
        const levels = Object.fromEntries(Object.entries(HEROES).map(([slug, hero]) => [slug, hero.level]));
        assert.deepEqual(levels, { wizard: 5, fighter: 5, cleric: 5 });
    });

    test("spell save DC is 8 + proficiency + casting modifier and spell attack is proficiency + modifier", () => {
        for (const slug of ["wizard", "cleric"]) {
            const { dc, toHit } = HEROES[slug].casting;
            //8 + 3 + 4 and 3 + 4
            assert.deepEqual([dc, toHit], [15, 7], slug);
        }
    });

    test("only the evoker wizard deals half with cantrips", () => {
        assert.equal(HEROES.wizard.casting.halfCantrips, true);
        assert.ok(!HEROES.cleric.casting.halfCantrips);
    });

    test("the champion has two attacks, criticals on 19 and a shove DC of 8 + proficiency + Strength", () => {
        const { attacksPerTurn, critOn, shoveDC } = HEROES.fighter;
        assert.deepEqual({ attacksPerTurn, critOn, shoveDC }, { attacksPerTurn: 2, critOn: 19, shoveDC: 15 });
    });

    test("weapons add proficiency and the ability to hit, and the ability to damage", () => {
        assert.equal(written(weaponOf(HEROES.fighter, "Greatsword")), "melee +7 2d6 + 4");
        assert.equal(written(weaponOf(HEROES.fighter, "Longbow")), "ranged +4 1d8 + 1");
        assert.equal(written(weaponOf(HEROES.cleric, "Mace")), "melee +5 1d6 + 2");
    });

    test("the Greatsword grazes for the Strength modifier and the Longbow does not graze", () => {
        assert.equal(weaponOf(HEROES.fighter, "Greatsword").graze, 4);
        assert.ok(!weaponOf(HEROES.fighter, "Longbow").graze);
    });
});

describe("spells", () => {
    test("every spell a hero lists is ready made", () => {
        const known = new Set(SPELLS.map(s => s.name));
        const missing = Object.values(HEROES).flatMap(h => h.spells ?? []).filter(name => !known.has(name));
        assert.deepEqual(missing, []);
    });

    test("each spell has its printed level, with 0 for a cantrip", () => {
        const levels = Object.fromEntries(SPELLS.map(s => [s.name, s.level]));
        const printed = {
            "Fire Bolt": 0, "Sacred Flame": 0, Bless: 1, "Guiding Bolt": 1,
            "Blindness/Deafness": 2, "Hold Person": 2, Shatter: 2, Fireball: 3,
        };
        for (const [name, level] of Object.entries(printed)) assert.equal(levels[name], level, name);
    });
});
