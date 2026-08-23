import { test } from "node:test";
import assert from "node:assert/strict";
import { roundStreams, slotOf, PURPOSES } from "../../../modules/encounter/rng.js";
import { idFactory, runPrefix } from "../../../modules/encounter/ids.js";

const draws = (stream, n) => Array.from({ length: n }, () => stream.d20());

//--- reproducibility, which is the whole point of the phase ---

test("roundStreams: the same address gives the same dice", () => {
    const a = roundStreams(7, 0, 1).for("striker", PURPOSES.ATTACK);
    const b = roundStreams(7, 0, 1).for("striker", PURPOSES.ATTACK);
    assert.deepEqual(draws(a, 20), draws(b, 20));
});

test("roundStreams: a different seed, run, round, slot or purpose is a different stream", () => {
    const base = () => draws(roundStreams(7, 0, 1).for("striker", PURPOSES.ATTACK), 10);
    const cases = [
        draws(roundStreams(8, 0, 1).for("striker", PURPOSES.ATTACK), 10),
        draws(roundStreams(7, 1, 1).for("striker", PURPOSES.ATTACK), 10),
        draws(roundStreams(7, 0, 2).for("striker", PURPOSES.ATTACK), 10),
        draws(roundStreams(7, 0, 1).for("caster", PURPOSES.ATTACK), 10),
        draws(roundStreams(7, 0, 1).for("striker", PURPOSES.SKILL), 10),
    ];
    cases.forEach((other, i) => assert.notDeepEqual(base(), other, `case ${i} collided with the base stream`));
});

test("roundStreams: asking for the same stream twice continues it rather than restarting it", () => {
    const rng = roundStreams(7, 0, 1);
    const first = rng.for("striker", PURPOSES.ATTACK).d20();
    const second = rng.for("striker", PURPOSES.ATTACK).d20();
    const fresh = roundStreams(7, 0, 1).for("striker", PURPOSES.ATTACK);
    assert.deepEqual([first, second], draws(fresh, 2));
});

//--- the property the pairing rests on ---

test("roundStreams: a purpose spending extra draws leaves the other purposes aligned", () => {
    /*
        The ablation in one line. One arm rolls a skill check before its attacks and the other does
        not; addressed by purpose, the attacks line up anyway. A single sequence would have shifted
        every attack in the arm that Demoralized.
    */
    const withSkill = roundStreams(7, 0, 1);
    withSkill.for("striker", PURPOSES.SKILL).d20();
    const withoutSkill = roundStreams(7, 0, 1);

    assert.deepEqual(
        draws(withSkill.for("striker", PURPOSES.ATTACK), 3),
        draws(withoutSkill.for("striker", PURPOSES.ATTACK), 3),
    );
});

test("roundStreams: a divergence cannot reach into the next round", () => {
    const diverged = roundStreams(7, 0, 1);
    draws(diverged.for("striker", PURPOSES.ATTACK), 5);
    //Round 2 is a fresh address, so what round 1 spent is irrelevant to it
    assert.deepEqual(
        draws(roundStreams(7, 0, 2).for("striker", PURPOSES.ATTACK), 3),
        draws(roundStreams(7, 0, 2).for("striker", PURPOSES.ATTACK), 3),
    );
});

test("slotOf: two creatures in one slot share an address, which is what a class comparison needs", () => {
    const swashbuckler = { id: "hero-swash", slotId: "striker" };
    const fighter = { id: "hero-fighter", slotId: "striker" };
    assert.equal(slotOf(swashbuckler), slotOf(fighter));
    assert.deepEqual(
        draws(roundStreams(7, 0, 1).for(slotOf(swashbuckler), PURPOSES.ATTACK), 5),
        draws(roundStreams(7, 0, 1).for(slotOf(fighter), PURPOSES.ATTACK), 5),
    );
});

test("slotOf: a creature with no slot addresses itself, so live play is unaffected", () => {
    assert.equal(slotOf({ id: "c1" }), "c1");
});

//--- ids ---

test("idFactory: the same run produces the same ids in the same order", () => {
    const one = idFactory(runPrefix({ runIndex: 3, round: 2, actorId: "a1", actionIndex: 1 }));
    const two = idFactory(runPrefix({ runIndex: 3, round: 2, actorId: "a1", actionIndex: 1 }));
    assert.deepEqual([one("frightened"), one("prone")], [two("frightened"), two("prone")]);
});

test("idFactory: one action applying the same condition twice keeps them separable", () => {
    const newId = idFactory(runPrefix({ runIndex: 0, round: 1, actorId: "a1", actionIndex: 0 }));
    assert.notEqual(newId("frightened"), newId("frightened"));
});

test("idFactory: two runs of the same fight do not collide", () => {
    const first = idFactory(runPrefix({ runIndex: 0, round: 1, actorId: "a1", actionIndex: 0 }));
    const second = idFactory(runPrefix({ runIndex: 1, round: 1, actorId: "a1", actionIndex: 0 }));
    assert.notEqual(first("frightened"), second("frightened"));
});
