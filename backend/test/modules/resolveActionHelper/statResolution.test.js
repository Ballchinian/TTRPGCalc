import { test } from "node:test";
import assert from "node:assert/strict";
import applyStatChanges from "../../../modules/resolveActionHelper/statResolution.js";
import { getStat, addToStat } from "../../../utility/statAccess.js";

/*
    Bonus and penalty stacking. This is where a debuff turns into a number, so the rules it encodes
    are the ones the recap later attributes damage to: same bonus type does not stack (the largest
    one applies), different types do, and a bonus and a penalty of the same type both land.
*/

const character = (effects = []) => ({
    id: "c1",
    name: "Test",
    effects,
    stats: {
        attributes: { ac: 20, dc: 25, hp: 50, str: 4, strHit: 12, dexHit: 10, speed: 25, resilient: 0 },
        saves: { fortitude: 10, reflex: 8, will: 12 },
        perception: 6,
        skills: { athletics: 9, acrobatics: 7, stealth: 5, thievery: 3, arcana: 4 },
        currentHealth: 50,
        maxHealth: 50,
    },
});

const cond = (slug, value, duration = { type: "manual" }) => ({ slug, value, duration });

//--- Speed, which nothing spends but several conditions shorten ---

test("applyStatChanges: encumbered takes its penalty off Speed as well as off Dexterity", () => {
    //Two modifiers on one module: -1 status to Dexterity-based rolls, -10 status feet of Speed
    const laden = applyStatChanges({}, character([cond("encumbered", 1)]));
    assert.equal(getStat(laden.stats, "speed"), 15);
    assert.equal(getStat(laden.stats, "ac"), 19);
});

test("applyStatChanges: a circumstance and a status penalty to Speed both land", () => {
    //A Rascal's Dirty Trick is circumstance, encumbered is status, so PF2e stacks them
    const both = applyStatChanges({}, character([cond("encumbered", 1), cond("dirty-trick", 1)]));
    assert.equal(getStat(both.stats, "speed"), 5);
});

//--- One-sided conditions, which face a named creature rather than the room ---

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

//--- Cover, whose degrees do not all reach the same stats ---

test("applyStatChanges: lesser cover is worth a point of AC and nothing else", () => {
    //Not even enough to Hide behind, which is why the Stealth bonus starts at standard cover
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

//--- applyStatChanges: no input, no change ---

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

//--- Which stats a condition reaches ---

test("applyStatChanges: frightened penalises every check and every DC by its value", () => {
    const out = applyStatChanges({}, character([cond("frightened", 2)]));
    //dcs: ac and the spell DC
    assert.equal(out.stats.attributes.ac, 18);
    assert.equal(out.stats.attributes.dc, 23);
    //checks: saves, skills, perception and both attack stats
    assert.equal(out.stats.saves.will, 10);
    assert.equal(out.stats.saves.reflex, 6);
    assert.equal(out.stats.skills.athletics, 7);
    assert.equal(out.stats.perception, 4);
    assert.equal(out.stats.attributes.strHit, 10);
    assert.equal(out.stats.attributes.dexHit, 8);
    //Not a check or a DC, so untouched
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
    //Strength-based and Will stay where they were
    assert.equal(out.stats.skills.athletics, 9);
    assert.equal(out.stats.saves.will, 12);
    assert.equal(out.stats.attributes.strHit, 12);
});

test("applyStatChanges: prone penalises attack rolls but leaves AC to off-guard", () => {
    //Both conditions grant off-guard; prone owning an AC penalty as well would double-count it
    const out = applyStatChanges({}, character([cond("prone", 1)]));
    assert.equal(out.stats.attributes.strHit, 10);
    assert.equal(out.stats.attributes.dexHit, 8);
    assert.equal(out.stats.attributes.ac, 20);
});

test("applyStatChanges: enfeebled reaches the melee damage modifier, not only the checks", () => {
    //str is what formatAction adds to melee damage, so leaving it out would undersell the debuff
    const out = applyStatChanges({}, character([cond("enfeebled", 2)]));
    assert.equal(out.stats.attributes.str, 2);
    assert.equal(out.stats.attributes.strHit, 10);
    assert.equal(out.stats.skills.athletics, 7);
    //Dexterity-based stats are untouched
    assert.equal(out.stats.attributes.dexHit, 10);
    assert.equal(out.stats.saves.reflex, 8);
});

test("applyStatChanges: stupefied reaches the spell DC, and so the spell attack derived from it", () => {
    const out = applyStatChanges({}, character([cond("stupefied", 3)]));
    assert.equal(out.stats.attributes.dc, 22);
    assert.equal(out.stats.saves.will, 9);
    assert.equal(out.stats.skills.arcana, 1);
    //Strength- and Dexterity-based rolls are not clouded by it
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

test("applyStatChanges: unconscious stacks its status penalty on top of the circumstance one from off-guard", () => {
    //offGuard:true puts off-guard on the creature, so both land on AC at once
    const out = applyStatChanges({}, character([cond("unconscious", 1), cond("off-guard", 1)]));
    assert.equal(out.stats.attributes.ac, 14, "-4 status and -2 circumstance");
    assert.equal(out.stats.saves.reflex, 4);
    assert.equal(out.stats.perception, 2);
});

test("applyStatChanges: blinded and deafened do not add up on Perception", () => {
    //Both are status penalties, so the larger one applies alone
    const out = applyStatChanges({}, character([cond("blinded", 1), cond("deafened", 1)]));
    assert.equal(out.stats.perception, 2, "-4 from blinded, not -6");
});

test("applyStatChanges: encumbered rolls exactly like the clumsy 1 it grants, and moves slower", () => {
    const enc = applyStatChanges({}, character([cond("encumbered", 1)]));
    const clumsy1 = applyStatChanges({}, character([cond("clumsy", 1)]));
    //Speed apart, the two are the same penalty: clumsy carries no Speed penalty of its own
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
    //These cost actions, gate features or track a threshold; none of them shifts a number
    const out = applyStatChanges({}, character([
        cond("slowed", 2), cond("stunned", 3), cond("panache", 1),
        cond("wounded", 2), cond("doomed", 1), cond("controlled", 1), cond("quickened", 1),
    ]));
    assert.deepEqual(out.stats.attributes, character().stats.attributes);
    assert.deepEqual(out.stats.saves, character().stats.saves);
});

//--- Stacking rules ---

test("applyStatChanges: two penalties of the same type do not stack, the larger one applies", () => {
    //frightened 3 and clumsy 1 are both status penalties to AC
    const out = applyStatChanges({}, character([cond("frightened", 3), cond("clumsy", 1)]));
    assert.equal(out.stats.attributes.ac, 17, "AC should drop by 3, not by 4");
    assert.equal(out.stats.skills.acrobatics, 4, "acrobatics is hit by both, so also only by 3");
    //Only frightened reaches athletics, so the value is the same either way
    assert.equal(out.stats.skills.athletics, 6);
});

test("applyStatChanges: penalties of different types do stack", () => {
    //frightened is a status penalty, off-guard a circumstance one
    const out = applyStatChanges({}, character([cond("frightened", 3), cond("off-guard", 1)]));
    assert.equal(out.stats.attributes.ac, 15, "3 status + 2 circumstance both apply");
});

test("applyStatChanges: a bonus and a penalty of the same type both apply", () => {
    //inspired-courage is a +1 status to attacks, frightened a -2 status to the same stat
    const out = applyStatChanges({}, character([cond("inspired-courage", 1), cond("frightened", 2)]));
    assert.equal(out.stats.attributes.strHit, 11, "+1 and -2 net to -1");
    assert.equal(out.stats.attributes.dexHit, 9);
});

test("applyStatChanges: fixedValue overrides the condition's own value", () => {
    //off-guard is always exactly -2 to AC, whatever level it is stored at
    const heavy = applyStatChanges({}, character([cond("off-guard", 5)]));
    const light = applyStatChanges({}, character([cond("off-guard", 1)]));
    assert.equal(heavy.stats.attributes.ac, 18);
    assert.equal(light.stats.attributes.ac, 18);
});

test("applyStatChanges: manual bonuses and condition penalties are independent halves of the same type", () => {
    const out = applyStatChanges({ ac: { status: 1 } }, character([cond("frightened", 2)]));
    assert.equal(out.stats.attributes.ac, 19, "+1 status bonus and -2 status penalty both land");
});

test("applyStatChanges: the larger of a manual bonus and a condition bonus wins", () => {
    //Both are status bonuses to attack rolls, so they do not stack
    const out = applyStatChanges({ strHit: { status: 3 } }, character([cond("inspired-courage", 1)]));
    assert.equal(out.stats.attributes.strHit, 15, "the +3 applies, the +1 is absorbed");
});

test("applyStatChanges: a negative manual bonus is read as a penalty of that type", () => {
    const out = applyStatChanges({ ac: { circumstance: -2 } }, character());
    assert.equal(out.stats.attributes.ac, 18);
});

//--- The breakdown the tooltips and the attribution maths read ---

test("applyStatChanges: records each contribution with its source, size and type", () => {
    const out = applyStatChanges({ ac: { item: 1 } }, character([cond("frightened", 2), cond("off-guard", 1)]));
    const ac = out._breakdown.ac;
    assert.deepEqual(
        [...ac].sort((a, b) => a.source.localeCompare(b.source)),
        [
            { source: "frightened", valueChange: -2, type: "status" },
            { source: "item bonus", valueChange: 1, type: "item" },
            { source: "off-guard", valueChange: -2, type: "circumstance" },
        ],
    );
});

test("applyStatChanges: an untouched stat gets no breakdown entry at all", () => {
    const out = applyStatChanges({}, character([cond("clumsy", 1)]));
    assert.ok(out._breakdown.ac, "AC is affected by clumsy");
    assert.equal(out._breakdown.athletics, undefined, "athletics is not");
});

test("applyStatChanges: the breakdown names only the source that actually applied", () => {
    //clumsy 1 loses to frightened 3, so it must not appear as if it contributed
    const out = applyStatChanges({}, character([cond("frightened", 3), cond("clumsy", 1)]));
    const sources = out._breakdown.ac.map(b => b.source);
    assert.deepEqual(sources, ["frightened"]);
});

//--- Offensive bonus reshaping ---

test("applyStatChanges: a weapon attack bonus reaches both attack stats", () => {
    const out = applyStatChanges({ weapon: { attack: { item: 1 } } }, character());
    assert.equal(out.stats.attributes.strHit, 13);
    assert.equal(out.stats.attributes.dexHit, 11);
});

test("applyStatChanges: a spell attack bonus lands on the DC stat and its damage half is discarded", () => {
    //dc.damage is a nested object; letting it into the flat map would produce NaN
    const out = applyStatChanges({ dc: { attack: { status: 2 }, damage: { bonusDice: { numRolled: 1 } } } }, character());
    assert.equal(out.stats.attributes.dc, 27);
    assert.ok(Number.isFinite(out.stats.attributes.dc));
});

test("applyStatChanges: a bonus to a stat the character does not have is ignored", () => {
    const out = applyStatChanges({ notAStat: { status: 5 } }, character());
    assert.deepEqual(out.stats.attributes, character().stats.attributes);
    assert.equal(out.stats.notAStat, undefined);
});

//--- statAccess: the flat-name-to-namespace mapping the above writes through ---

test("getStat: finds a stat in any namespace, and at the top level", () => {
    const { stats } = character();
    assert.equal(getStat(stats, "ac"), 20);
    assert.equal(getStat(stats, "will"), 12);
    assert.equal(getStat(stats, "athletics"), 9);
    assert.equal(getStat(stats, "perception"), 6);
    assert.equal(getStat(stats, "currentHealth"), 50);
});

test("getStat: reports a missing stat as undefined rather than 0", () => {
    //0 is a legitimate modifier, so the two must stay distinguishable
    assert.equal(getStat(character().stats, "telepathy"), undefined);
    assert.equal(getStat(null, "ac"), undefined);
});

test("addToStat: adds inside the namespace that holds the stat", () => {
    const { stats } = character();
    addToStat(stats, "ac", -2);
    addToStat(stats, "will", 1);
    addToStat(stats, "perception", 3);
    assert.equal(stats.attributes.ac, 18);
    assert.equal(stats.saves.will, 13);
    assert.equal(stats.perception, 9);
});

test("addToStat: an unknown stat is a no-op, not a new top-level key", () => {
    const { stats } = character();
    addToStat(stats, "telepathy", 4);
    assert.ok(!("telepathy" in stats));
});

