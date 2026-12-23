import { test } from "node:test";
import assert from "node:assert/strict";
import { conditionResolution } from "../../../modules/resolveActionHelper/actionResolution.ts";

const charWith = (effects = []) => ({ id: 1, effects, immunities: [], stats: { currentHealth: 50 } });

test("conditionResolution: adds a new condition with its level", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 });
    const eff = out.effects.find(e => e.slug === "frightened");
    assert.ok(eff, "frightened should be added");
    assert.equal(eff.value, 2);
});

test("conditionResolution: the fields an action pins to a condition survive onto the stored effect", () => {
    const [out] = conditionResolution([charWith()], {
        type: "addCondition", condition: "hidden", endsOnObviousAction: true, against: "opponent",
    }, { opponentId: 7 });
    const eff = out.effects.find(e => e.slug === "hidden");
    assert.equal(eff.endsOnObviousAction, true, "the frontend reads this back off the stored effect");
    assert.deepEqual(eff.against, [7]);
});

test("conditionResolution: reapplying a condition keeps the higher level", () => {
    const start = charWith([{ slug: "frightened", value: 3, duration: { type: "decrement" } }]);
    const [out] = conditionResolution([start], { type: "addCondition", condition: "frightened", adjustBy: 1 });
    assert.equal(out.effects.find(e => e.slug === "frightened").value, 3);
});

test("conditionResolution: restrained supersedes and removes grabbed", () => {
    const start = charWith([{ slug: "grabbed", value: 1, duration: { type: "manual" } }]);
    const [out] = conditionResolution([start], { type: "addCondition", condition: "restrained", adjustBy: 1 });
    assert.ok(out.effects.some(e => e.slug === "restrained"));
    assert.ok(!out.effects.some(e => e.slug === "grabbed"), "grabbed should be cleared by restrained");
});

test("conditionResolution: a condition covered by a more severe one is not added", () => {
    const start = charWith([{ slug: "restrained", value: 1, duration: { type: "manual" } }]);
    const [out] = conditionResolution([start], { type: "addCondition", condition: "grabbed", adjustBy: 1 });
    assert.ok(!out.effects.some(e => e.slug === "grabbed"), "grabbed is redundant while restrained");
});

test("conditionResolution: trait immunity (fear) blocks frightened", () => {
    const start = { ...charWith(), immunities: ["fear"] };
    const [out] = conditionResolution([start], { type: "addCondition", condition: "frightened", adjustBy: 2 });
    assert.ok(!out.effects.some(e => e.slug === "frightened"), "fear immunity should block frightened");
});

test("conditionResolution: a condition applied by a spell records what it defends itself with", () => {
    const provenance = { actor: { id: 9, name: "Caster", side: "hero" }, round: 2, castRank: 4, casterDC: 27 };
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 }, provenance);
    assert.deepEqual(out.effects.find(e => e.slug === "frightened").counteract, { rank: 4, dc: 27 });
});

test("conditionResolution: a condition applied by anything else records nothing to counteract against", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 });
    assert.equal(out.effects.find(e => e.slug === "frightened").counteract, undefined);
});

test("conditionResolution: turn-based durations record whose turn they end on", () => {
    const provenance = { actor: { id: 9, name: "Caster", side: "hero" }, round: 3 };
    const effect = { type: "addCondition", condition: "frightened", adjustBy: 1, duration: { type: "sustained" } };
    const [out] = conditionResolution([charWith()], effect, provenance);
    const { duration } = out.effects.find(e => e.slug === "frightened");
    assert.equal(duration.actorId, 9);
    assert.equal(duration.actorName, "Caster");
    assert.equal(duration.appliedRound, 3);
});

test("conditionResolution: removeCondition strips the effect", () => {
    const start = charWith([{ slug: "frightened", value: 2, duration: { type: "decrement" } }]);
    const [out] = conditionResolution([start], { type: "removeCondition", condition: "frightened" });
    assert.ok(!out.effects.some(e => e.slug === "frightened"));
});

const provenance = {
    actor: { id: "wizard-1", name: "Ezren", side: "hero" },
    round: 2,
    actionName: "Fear",
};

test("conditionResolution: stamps applier, round and action on a new condition", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 2 }, provenance);
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.deepEqual(src.appliedBy, { id: "wizard-1", name: "Ezren", side: "hero" });
    assert.equal(src.appliedRound, 2);
    assert.equal(src.appliedByAction, "Fear");
    assert.ok(src.instanceId, "an instance id should be generated");
});

test("conditionResolution: a condition applied with no provenance still gets an instance id", () => {
    const [out] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 });
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.ok(src.instanceId);
    assert.equal(src.appliedBy, null);
    assert.equal(src.appliedRound, null);
});

test("conditionResolution: two applications of the same condition get distinct instance ids", () => {
    const [a] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 }, provenance);
    const [b] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 }, provenance);
    assert.notEqual(
        a.effects.find(e => e.slug === "frightened").source.instanceId,
        b.effects.find(e => e.slug === "frightened").source.instanceId,
    );
});

test("conditionResolution: raising the level hands the instance to the new applier", () => {
    const [first] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 1 }, provenance);
    const second = { actor: { id: "bard-1", name: "Lem", side: "hero" }, round: 3, actionName: "Bon Mot" };
    const [out] = conditionResolution([first], { type: "addCondition", condition: "frightened", adjustBy: 3 }, second);
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.equal(out.effects.find(e => e.slug === "frightened").value, 3);
    assert.equal(src.appliedBy.name, "Lem", "the higher value is the one doing the work, so credit moves");
    assert.equal(src.appliedRound, 3);
});

test("conditionResolution: an equal or lower reapplication leaves credit with the standing value", () => {
    const [first] = conditionResolution([charWith()], { type: "addCondition", condition: "frightened", adjustBy: 3 }, provenance);
    const firstId = first.effects.find(e => e.slug === "frightened").source.instanceId;
    const second = { actor: { id: "bard-1", name: "Lem", side: "hero" }, round: 3, actionName: "Bon Mot" };
    const [out] = conditionResolution([first], { type: "addCondition", condition: "frightened", adjustBy: 1 }, second);
    const src = out.effects.find(e => e.slug === "frightened").source;
    assert.equal(src.appliedBy.name, "Ezren");
    assert.equal(src.instanceId, firstId, "the instance is unchanged, only the duration refreshes");
});
