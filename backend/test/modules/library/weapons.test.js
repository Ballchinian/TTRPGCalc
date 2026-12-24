import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { formatAction } from "../../../modules/resolveActionHelper/formatAction.ts";
import { buildTraitProfile } from "../../../modules/actions/traitModules/traitModules.ts";
import { actionCostOf } from "../../../modules/encounter/legality.ts";
import { actor, target } from "../resolveActionHelper/resolveActionHelper/fixtures.js";
import { weapon, averages, damageTypes } from "./fixtures.js";

const striking = name => `+1 Striking ${name}`;
const bothOf = name => [weapon(name), weapon(striking(name))];
const PLAIN = ["Dagger", "Shortsword", "Rapier", "Longsword", "Greatsword", "Maul", "Staff", "Shortbow"];

describe("promise 5: weapon damage with Strength +4", () => {
    //The average on a hit, then on a critical hit: twice the hit, plus one deadly die that is not doubled
    const PUBLISHED = [
        ["Dagger", "1d4+4", 6.5, 13],
        ["Shortsword", "1d6+4", 7.5, 15],
        ["Rapier", "1d6+4, deadly d8", 7.5, 19.5],
        ["Longsword", "1d8+4", 8.5, 17],
        ["Greatsword", "1d12+4", 10.5, 21],
        ["Maul", "1d12+4", 10.5, 21],
        ["Staff", "1d4+4", 6.5, 13],
        ["Shortbow", "1d6, deadly d10", 3.5, 12.5],
        [striking("Dagger"), "2d4+4", 9, 18],
        [striking("Shortsword"), "2d6+4", 11, 22],
        [striking("Rapier"), "2d6+4, deadly d8", 11, 26.5],
        [striking("Longsword"), "2d8+4", 13, 26],
        [striking("Greatsword"), "2d12+4", 17, 34],
        [striking("Maul"), "2d12+4", 17, 34],
        [striking("Staff"), "2d4+4", 9, 18],
        [striking("Shortbow"), "2d6, deadly d10", 7, 19.5],
    ];
    for (const [name, dice, hit, critical] of PUBLISHED) {
        test(`${name} deals ${dice}`, () => {
            assert.deepEqual(averages(weapon(name)), [critical, hit, 0, 0]);
        });
    }

    test("a staff in two hands rolls d8s", () => {
        const inTwoHands = name => averages({ ...weapon(name), grip: "two" });
        assert.deepEqual(inTwoHands("Staff"), [17, 8.5, 0, 0]);
        assert.deepEqual(inTwoHands(striking("Staff")), [26, 13, 0, 0]);
    });
});

describe("promise 5: weapon attack rolls", () => {
    //Strength is +10 to hit and Dexterity +15, so only finesse and the bow reach 15. A second Strike is at -5, or -4 when agile
    const { stats } = actor();
    const nimble = mapAttacks => actor({ mapAttacks, stats: { ...stats, attributes: { ...stats.attributes, strHit: 10, dexHit: 15 } } });
    const rollsOf = name => [0, 1].map(mapAttacks =>
        formatAction("avg", nimble(mapAttacks), [target()], { actionData: weapon(name) }).entries[0].rollModifier.value);

    const PUBLISHED = {
        Dagger: [15, 11], Shortsword: [15, 11], Rapier: [15, 10], Longsword: [10, 5],
        Greatsword: [10, 5], Maul: [10, 5], Staff: [10, 5], Shortbow: [15, 10],
    };
    for (const [name, [first, second]] of Object.entries(PUBLISHED)) {
        test(`${name} attacks at +${first} then +${second}, and one better with its rune`, () => {
            assert.deepEqual(rollsOf(name), [first, second]);
            assert.deepEqual(rollsOf(striking(name)), [first + 1, second + 1]);
        });
    }

    test("every weapon attacks AC for one action", () => {
        for (const entry of PLAIN.flatMap(bothOf)) {
            const { targetDC } = formatAction("avg", actor(), [target()], { actionData: entry }).entries[0];
            assert.deepEqual([targetDC.value, actionCostOf({ weapon: entry })], [22, 1], entry.name);
        }
    });
});

describe("promise 5: what kind of weapon each is", () => {
    const PUBLISHED = [
        ["Dagger", "knife", "piercing", "slashing"],
        ["Shortsword", "sword", "piercing", "slashing"],
        ["Rapier", "sword", "piercing"],
        ["Longsword", "sword", "slashing", "piercing"],
        ["Greatsword", "sword", "slashing", "piercing"],
        ["Maul", "hammer", "bludgeoning"],
        ["Staff", "club", "bludgeoning"],
        ["Shortbow", "bow", "piercing"],
    ];
    for (const [name, group, type, versatile] of PUBLISHED) {
        test(`${name}: ${group}, ${type}${versatile ? `, versatile ${versatile}` : ""}`, () => {
            for (const entry of bothOf(name)) {
                assert.equal(entry.group, group);
                assert.deepEqual(damageTypes(entry), [type]);
                assert.equal(buildTraitProfile(entry.traits, entry.group).versatileDamageType?.toLowerCase(), versatile);
            }
        });
    }

    test("only the dagger can be thrown", () => {
        const thrown = PLAIN.flatMap(bothOf).filter(entry => buildTraitProfile(entry.traits).thrown);
        assert.deepEqual(thrown.map(entry => entry.name), ["Dagger", striking("Dagger")]);
    });

    test("the rapier can disarm and the maul can shove", () => {
        const allHave = (name, trait) => bothOf(name).every(entry => entry.traits.some(t => t.name === trait));
        assert.ok(allHave("Rapier", "disarm"));
        assert.ok(allHave("Maul", "shove"));
    });
});
