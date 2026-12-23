import { test } from "node:test";
import assert from "node:assert/strict";
import applyStatChanges from "../../../../modules/resolveActionHelper/statResolution.ts";
import { getStat } from "../../../../utility/statAccess.ts";
import { character, cond } from "./fixtures.js";

test("applyStatChanges: encumbered takes its penalty off Speed as well as off Dexterity", () => {
    const laden = applyStatChanges({}, character([cond("encumbered", 1)]));
    assert.equal(getStat(laden.stats, "speed"), 15);
    assert.equal(getStat(laden.stats, "ac"), 19);
});

test("applyStatChanges: a one-sided condition only counts against the creature it names", () => {
    const feinted = character([{ ...cond("off-guard", 1), against: ["feinter"] }]);
    assert.equal(getStat(applyStatChanges({}, feinted, "feinter").stats, "ac"), 18, "the feinter gets the -2");
    assert.equal(getStat(applyStatChanges({}, feinted, "someone-else").stats, "ac"), 20, "nobody else does");
});

test("applyStatChanges: with no opponent to read it against, a one-sided condition applies to nobody", () => {
    const feinted = character([{ ...cond("off-guard", 1), against: ["feinter"] }]);
    assert.equal(getStat(applyStatChanges({}, feinted).stats, "ac"), 20);
});

test("applyStatChanges: a condition that names nobody still faces everyone", () => {
    assert.equal(getStat(applyStatChanges({}, character([cond("off-guard", 1)]), "anyone").stats, "ac"), 18);
});

test("applyStatChanges: Bon Mot penalises Perception and Will and leaves the other saves alone", () => {
    const quipped = applyStatChanges({}, character([cond("bon-mot", 3)]));
    assert.equal(getStat(quipped.stats, "perception"), 3);
    assert.equal(getStat(quipped.stats, "will"), 9);
    assert.equal(getStat(quipped.stats, "reflex"), 8);
    assert.equal(getStat(quipped.stats, "fortitude"), 10);
});

test("applyStatChanges: lesser cover is worth a point of AC and nothing else", () => {
    const out = applyStatChanges({}, character([cond("cover", 1)]));
    assert.equal(getStat(out.stats, "ac"), 21);
    assert.equal(getStat(out.stats, "reflex"), 8);
    assert.equal(getStat(out.stats, "stealth"), 5);
});

test("applyStatChanges: standard cover reaches Reflex and Stealth as well", () => {
    const out = applyStatChanges({}, character([cond("cover", 2)]));
    assert.equal(getStat(out.stats, "ac"), 22);
    assert.equal(getStat(out.stats, "reflex"), 10);
    assert.equal(getStat(out.stats, "stealth"), 7);
});

test("applyStatChanges: greater cover carries its whole bonus everywhere", () => {
    const out = applyStatChanges({}, character([cond("cover", 4)]));
    assert.equal(getStat(out.stats, "ac"), 24);
    assert.equal(getStat(out.stats, "reflex"), 12);
    assert.equal(getStat(out.stats, "stealth"), 9);
});

test("applyStatChanges: leaves every stat alone when there are no bonuses or effects", () => {
    const out = applyStatChanges({}, character());
    assert.deepEqual(out.stats.attributes, character().stats.attributes);
    assert.deepEqual(out.stats.saves, character().stats.saves);
    assert.equal(out.stats.perception, 6);
});

test("applyStatChanges: does not mutate the character it was given", () => {
    const original = character([cond("frightened", 3)]);
    applyStatChanges({ ac: { status: 2 } }, original);
    assert.equal(original.stats.attributes.ac, 20);
    assert.equal(original.stats.saves.will, 12);
    assert.equal(original.stats.perception, 6);
});

test("applyStatChanges: frightened penalises every check and every DC by its value", () => {
    const out = applyStatChanges({}, character([cond("frightened", 2)]));
    assert.equal(out.stats.attributes.ac, 18);
    assert.equal(out.stats.attributes.dc, 23);
    assert.equal(out.stats.saves.will, 10);
    assert.equal(out.stats.saves.reflex, 6);
    assert.equal(out.stats.skills.athletics, 7);
    assert.equal(out.stats.perception, 4);
    assert.equal(out.stats.attributes.strHit, 10);
    assert.equal(out.stats.attributes.dexHit, 8);
    assert.equal(out.stats.attributes.str, 4);
    assert.equal(out.stats.attributes.hp, 50);
});

test("applyStatChanges: clumsy reaches only the Dexterity-based stats", () => {
    const out = applyStatChanges({}, character([cond("clumsy", 2)]));
    assert.equal(out.stats.attributes.ac, 18);
    assert.equal(out.stats.saves.reflex, 6);
    assert.equal(out.stats.skills.acrobatics, 5);
    assert.equal(out.stats.skills.stealth, 3);
    assert.equal(out.stats.attributes.dexHit, 8);
    assert.equal(out.stats.skills.athletics, 9);
    assert.equal(out.stats.saves.will, 12);
    assert.equal(out.stats.attributes.strHit, 12);
});

test("applyStatChanges: prone penalises attack rolls but leaves AC to off-guard", () => {
    const out = applyStatChanges({}, character([cond("prone", 1)]));
    assert.equal(out.stats.attributes.strHit, 10);
    assert.equal(out.stats.attributes.dexHit, 8);
    assert.equal(out.stats.attributes.ac, 20);
});

test("applyStatChanges: enfeebled reaches the melee damage modifier, not only the checks", () => {
    const out = applyStatChanges({}, character([cond("enfeebled", 2)]));
    assert.equal(out.stats.attributes.str, 2);
    assert.equal(out.stats.attributes.strHit, 10);
    assert.equal(out.stats.skills.athletics, 7);
    assert.equal(out.stats.attributes.dexHit, 10);
    assert.equal(out.stats.saves.reflex, 8);
});

test("applyStatChanges: stupefied reaches the spell DC, and so the spell attack derived from it", () => {
    const out = applyStatChanges({}, character([cond("stupefied", 3)]));
    assert.equal(out.stats.attributes.dc, 22);
    assert.equal(out.stats.saves.will, 9);
    assert.equal(out.stats.skills.arcana, 1);
    assert.equal(out.stats.attributes.strHit, 12);
    assert.equal(out.stats.saves.reflex, 8);
});

test("applyStatChanges: drained lands on Fortitude and nowhere else", () => {
    const out = applyStatChanges({}, character([cond("drained", 2)]));
    assert.equal(out.stats.saves.fortitude, 8);
    assert.equal(out.stats.saves.will, 12);
    assert.equal(out.stats.attributes.ac, 20);
});

test("applyStatChanges: sickened penalises every check and DC, the same reach as frightened", () => {
    const sick = applyStatChanges({}, character([cond("sickened", 2)]));
    const scared = applyStatChanges({}, character([cond("frightened", 2)]));
    assert.deepEqual(sick.stats.attributes, scared.stats.attributes);
    assert.deepEqual(sick.stats.saves, scared.stats.saves);
    assert.equal(sick.stats.perception, scared.stats.perception);
});

test("applyStatChanges: encumbered rolls exactly like the clumsy 1 it grants, and moves slower", () => {
    const enc = applyStatChanges({}, character([cond("encumbered", 1)]));
    const clumsy1 = applyStatChanges({}, character([cond("clumsy", 1)]));
    const { speed: encSpeed, ...encRolls } = enc.stats.attributes;
    const { speed: clumsySpeed, ...clumsyRolls } = clumsy1.stats.attributes;
    assert.deepEqual(encRolls, clumsyRolls);
    assert.deepEqual(enc.stats.saves, clumsy1.stats.saves);
    assert.equal(clumsySpeed, 25);
    assert.equal(encSpeed, 15);
});

test("applyStatChanges: fascinated reaches Perception and the skills, but not saves or AC", () => {
    const out = applyStatChanges({}, character([cond("fascinated", 1)]));
    assert.equal(out.stats.perception, 4);
    assert.equal(out.stats.skills.stealth, 3);
    assert.equal(out.stats.saves.will, 12);
    assert.equal(out.stats.attributes.ac, 20);
});

test("applyStatChanges: a condition with no stat modifier changes nothing", () => {
    const out = applyStatChanges({}, character([
        cond("slowed", 2), cond("stunned", 3), cond("panache", 1),
        cond("wounded", 2), cond("doomed", 1), cond("controlled", 1), cond("quickened", 1),
    ]));
    assert.deepEqual(out.stats.attributes, character().stats.attributes);
    assert.deepEqual(out.stats.saves, character().stats.saves);
});

test("applyStatChanges: fixedValue overrides the condition's own value", () => {
    const heavy = applyStatChanges({}, character([cond("off-guard", 5)]));
    const light = applyStatChanges({}, character([cond("off-guard", 1)]));
    assert.equal(heavy.stats.attributes.ac, 18);
    assert.equal(light.stats.attributes.ac, 18);
});
