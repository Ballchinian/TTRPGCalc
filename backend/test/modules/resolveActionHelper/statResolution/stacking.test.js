import { test } from "node:test";
import assert from "node:assert/strict";
import applyStatChanges from "../../../../modules/resolveActionHelper/statResolution.ts";
import { getStat } from "../../../../utility/statAccess.ts";
import { character, cond } from "./fixtures.js";

test("applyStatChanges: a circumstance and a status penalty to Speed both land", () => {
    const both = applyStatChanges({}, character([cond("encumbered", 1), cond("dirty-trick", 1)]));
    assert.equal(getStat(both.stats, "speed"), 5);
});

test("applyStatChanges: unconscious stacks its status penalty on top of the circumstance one from off-guard", () => {
    const out = applyStatChanges({}, character([cond("unconscious", 1), cond("off-guard", 1)]));
    assert.equal(out.stats.attributes.ac, 14, "-4 status and -2 circumstance");
    assert.equal(out.stats.saves.reflex, 4);
    assert.equal(out.stats.perception, 2);
});

test("applyStatChanges: blinded and deafened do not add up on Perception", () => {
    const out = applyStatChanges({}, character([cond("blinded", 1), cond("deafened", 1)]));
    assert.equal(out.stats.perception, 2, "-4 from blinded, not -6");
});

test("applyStatChanges: two penalties of the same type do not stack, the larger one applies", () => {
    const out = applyStatChanges({}, character([cond("frightened", 3), cond("clumsy", 1)]));
    assert.equal(out.stats.attributes.ac, 17, "AC should drop by 3, not by 4");
    assert.equal(out.stats.skills.acrobatics, 4, "acrobatics is hit by both, so also only by 3");
    assert.equal(out.stats.skills.athletics, 6);
});

test("applyStatChanges: penalties of different types do stack", () => {
    const out = applyStatChanges({}, character([cond("frightened", 3), cond("off-guard", 1)]));
    assert.equal(out.stats.attributes.ac, 15, "3 status + 2 circumstance both apply");
});

test("applyStatChanges: a bonus and a penalty of the same type both apply", () => {
    const out = applyStatChanges({}, character([cond("inspired-courage", 1), cond("frightened", 2)]));
    assert.equal(out.stats.attributes.strHit, 11, "+1 and -2 net to -1");
    assert.equal(out.stats.attributes.dexHit, 9);
});

test("applyStatChanges: manual bonuses and condition penalties are independent halves of the same type", () => {
    const out = applyStatChanges({ ac: { status: 1 } }, character([cond("frightened", 2)]));
    assert.equal(out.stats.attributes.ac, 19, "+1 status bonus and -2 status penalty both land");
});

test("applyStatChanges: the larger of a manual bonus and a condition bonus wins", () => {
    const out = applyStatChanges({ strHit: { status: 3 } }, character([cond("inspired-courage", 1)]));
    assert.equal(out.stats.attributes.strHit, 15, "the +3 applies, the +1 is absorbed");
});
