import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { beginTurn } from "../../../../modules/encounter/turn.ts";
import { hero, foe, find, roundEnd } from "./fixtures.js";

const open = (combatants, id) => find(combatants, id).actionsRemaining.filter(Boolean).length;
const slugs = (combatants, id) => find(combatants, id).effects.map(e => e.slug);
const begin = (combatants, actorId, round = 1, settings) => beginTurn({ combatants, actorId, round, settings });

const cast = (combatants, targetId, effect) => combatants.map(c => (c.id === targetId ? { ...c, effects: [...c.effects, effect] } : c));
const held = (slug, value) => ({ slug, value, duration: { type: "manual" } });
const slowFor = (remaining, { by = "h1", round = 1 } = {}) => ({
    slug: "slowed", value: 1, duration: { type: "rounds", remaining },
    source: { appliedBy: { id: by, name: by }, appliedRound: round },
});

describe("losing actions at the start of a turn", () => {
    test("slowed before its turn, a creature loses the action in that same round", () => {
        const after = begin([hero(), foe({ effects: [held("slowed", 1)] })], "f1");
        assert.equal(open(after, "f1"), 2);
        assert.deepEqual(slugs(after, "f1"), ["slowed"]);
    });

    test("stunned is paid off by the actions it takes", () => {
        const after = begin([hero(), foe({ effects: [held("stunned", 5)] })], "f1");
        assert.equal(open(after, "f1"), 0);
        assert.equal(find(after, "f1").effects[0].value, 2);
    });

    test("only the creature whose turn it is loses anything", () => {
        const after = begin([hero(), foe({ effects: [held("stunned", 1)] })], "h1");
        assert.deepEqual(slugs(after, "f1"), ["stunned"]);
    });

    test("coming back to a turn already begun neither refills nor charges it again", () => {
        const once = begin([hero(), foe({ effects: [held("stunned", 4)] })], "f1");
        const spent = once.map(c => ({ ...c, actionsRemaining: [false, false, false] }));
        const twice = begin(spent, "f1");
        assert.equal(open(twice, "f1"), 0);
        assert.equal(find(twice, "f1").effects[0].value, 1);
    });

    test("the round end leaves stunned to be paid on the creature's own turn", () => {
        const { combatants } = roundEnd([hero(), foe({ effects: [held("stunned", 1)] })]);
        assert.deepEqual(slugs(combatants, "f1"), ["stunned"]);
        const after = begin(combatants, "f1", 2);
        assert.equal(open(after, "f1"), 2);
        assert.deepEqual(slugs(after, "f1"), []);
    });
});

describe("conditions counted in rounds", () => {
    //The foe has already acted when the hero casts, so the first turn it can lose an action on is next round's
    const castAfterFoeActed = (effect) => cast(begin(begin([hero(), foe()], "f1"), "h1"), "f1", effect);
    const nextRound = (combatants, round) => roundEnd(combatants, { round }).combatants;

    test("a one-round slow costs exactly one action, then ends as its caster's next turn begins", () => {
        const foeUp = begin(nextRound(castAfterFoeActed(slowFor(1)), 1), "f1", 2);
        assert.equal(open(foeUp, "f1"), 2);
        const casterUp = begin(foeUp, "h1", 2);
        assert.deepEqual(slugs(casterUp, "f1"), []);
        assert.equal(open(begin(nextRound(casterUp, 2), "f1", 3), "f1"), 3);
    });

    test("a two-round slow costs an action on two turns", () => {
        let board = castAfterFoeActed(slowFor(2));
        const actions = [2, 3, 4].map(round => {
            board = begin(nextRound(board, round - 1), "f1", round);
            const left = open(board, "f1");
            board = begin(board, "h1", round);
            return left;
        });
        assert.deepEqual(actions, [2, 2, 3]);
    });

    test("one cast before the target acts is spent on that turn alone", () => {
        const foeUp = begin(cast(begin([hero(), foe()], "h1"), "f1", slowFor(1)), "f1");
        assert.equal(open(foeUp, "f1"), 2);
        const casterUp = begin(nextRound(foeUp, 1), "h1", 2);
        assert.equal(open(begin(casterUp, "f1", 2), "f1"), 3);
    });

    test("one whose caster has left the fight runs out with the round", () => {
        const { combatants } = roundEnd([foe({ effects: [slowFor(1, { by: "gone" })] })]);
        assert.deepEqual(slugs(combatants, "f1"), []);
    });

    test("a round its caster never took a turn in still counts", () => {
        const skipped = nextRound([hero(), foe({ effects: [slowFor(1)] })], 2);
        assert.deepEqual(slugs(skipped, "f1"), []);
    });

    test("one added by hand counts from whoever's turn it was added on", () => {
        const byHand = {
            slug: "slowed", value: 1, duration: { type: "rounds", remaining: 1, actorId: "h1" },
            source: { appliedBy: null, appliedRound: 1 },
        };
        const foeUp = begin(nextRound(castAfterFoeActed(byHand), 1), "f1", 2);
        assert.equal(open(foeUp, "f1"), 2);
        assert.deepEqual(slugs(begin(foeUp, "h1", 2), "f1"), []);
    });

    test("with automatic tracking off, actions are still lost but nothing runs out", () => {
        const settings = { autoDecrementConditions: false };
        const board = roundEnd(castAfterFoeActed(slowFor(1)), { settings }).combatants;
        const after = begin(begin(board, "h1", 2, settings), "f1", 2, settings);
        assert.equal(open(after, "f1"), 2);
        assert.deepEqual(slugs(after, "f1"), ["slowed"]);
    });
});
