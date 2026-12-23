import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
    applyEffectsToChar, commitResolved, manageOffGuard, hydrateDuration, hydrateEffects,
} from "../../../modules/encounter/commit.js";

/*
    What a resolved action actually does to a character. The choose path is the half that matters here:
    nothing has been applied yet, so every rule about a condition meeting one already there is enforced
    in this file.
*/

const char = (overrides = {}) => ({
    id: "t1", name: "Goblin", side: "foe",
    effects: [], offGuardSources: [], immunities: [],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    ...overrides,
});

const context = { actorId: "a1", actorName: "Valeros", actorSide: "hero", round: 2, actionName: "Trip" };

const addCondition = (condition, adjustBy = 1, extra = {}) =>
    ({ type: "addCondition", condition, adjustBy, duration: { type: "manual" }, ...extra });

const apply = (start, effects, opts) => applyEffectsToChar(start, effects, context, opts);
const slugs = (c) => c.effects.map(e => e.slug);
const valueOf = (c, slug) => c.effects.find(e => e.slug === slug)?.value;

describe("damage and healing", () => {
    test("damage comes off, temp HP first", () => {
        const start = char({ stats: { currentHealth: 40, maxHealth: 40, tempHP: 5 } });
        const after = apply(start, [{ type: "damage", resolvedValue: 8 }]);
        assert.equal(after.stats.tempHP, 0);
        assert.equal(after.stats.currentHealth, 37);
    });

    test("healing cannot take a creature past its maximum", () => {
        const start = char({ stats: { currentHealth: 38, maxHealth: 40, tempHP: 0 } });
        assert.equal(apply(start, [{ type: "healing", resolvedValue: 10 }]).stats.currentHealth, 40);
    });

    test("ignoreHP leaves the hit points alone but still lands the conditions", () => {
        const after = apply(char(), [{ type: "damage", resolvedValue: 8 }, addCondition("prone")], { ignoreHP: true });
        assert.equal(after.stats.currentHealth, 40);
        assert.ok(slugs(after).includes("prone"));
    });

    test("persistent damage moves no hit points when it is applied", () => {
        assert.equal(apply(char(), [{ type: "damage", category: "persistent", resolvedValue: 5 }]).stats.currentHealth, 40);
    });

    test("temporary HP keeps the higher pool rather than stacking", () => {
        const start = char({ stats: { currentHealth: 40, maxHealth: 40, tempHP: 8 } });
        assert.equal(apply(start, [{ type: "tempHP", value: 5 }]).stats.tempHP, 8);
        assert.equal(apply(start, [{ type: "tempHP", value: 12 }]).stats.tempHP, 12);
    });
});

describe("a condition meeting one already there", () => {
    test("the higher level stands", () => {
        const start = char({ effects: [{ slug: "frightened", value: 3, duration: { type: "manual" } }] });
        assert.equal(valueOf(apply(start, [addCondition("frightened", 1)]), "frightened"), 3);
    });

    test("a bigger application raises it", () => {
        const start = char({ effects: [{ slug: "frightened", value: 1, duration: { type: "manual" } }] });
        assert.equal(valueOf(apply(start, [addCondition("frightened", 3)]), "frightened"), 3);
    });

    test("restrained supersedes and removes grabbed", () => {
        const start = char({ effects: [{ slug: "grabbed", value: 1, duration: { type: "manual" } }] });
        assert.ok(!slugs(apply(start, [addCondition("restrained")])).includes("grabbed"));
    });

    test("grabbed is not added to a creature already restrained", () => {
        const start = char({ effects: [{ slug: "restrained", value: 1, duration: { type: "manual" } }] });
        assert.ok(!slugs(apply(start, [addCondition("grabbed")])).includes("grabbed"));
    });

    test("removeCondition strips it", () => {
        const start = char({ effects: [{ slug: "frightened", value: 2, duration: { type: "manual" } }] });
        assert.deepEqual(slugs(apply(start, [{ type: "removeCondition", condition: "frightened" }])), []);
    });
});

describe("what a creature can take", () => {
    const applied = (start, condition, adjustBy, extra) => apply(start, [addCondition(condition, adjustBy, extra)]);

    test("a mindless creature is not frightened or put to flight", () => {
        const mindless = char({ immunities: ["Mental"] });
        assert.deepEqual(slugs(applied(mindless, "frightened", 2)), []);
        assert.deepEqual(slugs(applied(mindless, "fleeing")), []);
    });

    test("immunity to one condition does not stop another", () => {
        assert.deepEqual(slugs(applied(char({ immunities: ["prone"] }), "slowed")), ["slowed"]);
    });

    test("a level never passes the condition's own maximum", () => {
        assert.equal(valueOf(applied(char(), "prone", 3), "prone"), 1);
    });
});

describe("persistent damage as a condition", () => {
    const burn = (n) => addCondition("persistent fire", n, { damageType: "fire", duration: { type: "flatCheck" } });

    test("it lands with its damage type recorded for the turn-end tick", () => {
        const after = apply(char(), [burn(5)]);
        assert.equal(after.effects[0].damageType, "fire");
        assert.equal(after.effects[0].value, 5);
    });

    test("an immune creature takes none of it", () => {
        assert.deepEqual(slugs(apply(char({ immunities: ["fire"] }), [burn(5)])), []);
    });

    test("the same type does not stack: the higher amount stands", () => {
        const after = apply(apply(char(), [burn(5)]), [burn(2)]);
        assert.equal(after.effects.length, 1);
        assert.equal(after.effects[0].value, 5);
    });
});

describe("off-guard follows what grants it", () => {
    test("applying prone makes the creature off-guard and records why", () => {
        const after = apply(char(), [addCondition("prone")]);
        assert.ok(slugs(after).includes("off-guard"));
        assert.deepEqual(after.offGuardSources, ["prone"]);
    });

    test("removing the last source takes the off-guard with it", () => {
        const proned = apply(char(), [addCondition("prone")]);
        const after = apply(proned, [{ type: "removeCondition", condition: "prone" }]);
        assert.deepEqual(slugs(after), []);
        assert.deepEqual(after.offGuardSources, []);
    });

    test("one source going leaves the off-guard while another stands", () => {
        const both = apply(apply(char(), [addCondition("prone")]), [addCondition("grabbed")]);
        const after = apply(both, [{ type: "removeCondition", condition: "prone" }]);
        assert.ok(slugs(after).includes("off-guard"));
        assert.deepEqual(after.offGuardSources, ["grabbed"]);
    });

    test("the off-guard inherits the applier of the condition feeding it", () => {
        const after = apply(char(), [addCondition("prone")]);
        const offGuard = after.effects.find(e => e.slug === "off-guard");
        assert.equal(offGuard.source.appliedBy.id, "a1");
        assert.equal(offGuard.source.viaCondition, "prone");
    });

    test("it still gets its own instance id, so the recap counts two applications not one", () => {
        const after = apply(char(), [addCondition("prone")]);
        const prone = after.effects.find(e => e.slug === "prone");
        const offGuard = after.effects.find(e => e.slug === "off-guard");
        assert.notEqual(prone.source.instanceId, offGuard.source.instanceId);
    });

    test("manageOffGuard on its own adds and removes the same way", () => {
        const added = manageOffGuard(char(), "flanking", "add", {});
        assert.deepEqual(added.offGuardSources, ["flanking"]);
        assert.deepEqual(manageOffGuard(added, "flanking", "remove").offGuardSources, []);
    });
});

describe("what a condition is stamped with", () => {
    test("who applied it, in which round, with which action", () => {
        const source = apply(char(), [addCondition("frightened", 2)]).effects[0].source;
        assert.equal(source.appliedBy.id, "a1");
        assert.equal(source.appliedRound, 2);
        assert.equal(source.appliedByAction, "Trip");
    });

    test("a duration on the applier's clock learns whose turn it hangs on", () => {
        const hydrated = hydrateDuration({ type: "endOfNextTurn" }, context);
        assert.equal(hydrated.actorId, "a1");
        assert.equal(hydrated.appliedRound, 2);
    });

    test("one already carrying an actor is left alone", () => {
        const already = { type: "endOfNextTurn", actorId: "someone-else", appliedRound: 1 };
        assert.deepEqual(hydrateDuration(already, context), already);
    });

    test("a target-clock duration only needs the round it was applied in", () => {
        assert.deepEqual(hydrateDuration({ type: "startOfTargetTurn" }, context), { type: "startOfTargetTurn", appliedRound: 2 });
    });

    test("a one-sided condition is aimed at the creature on the other side", () => {
        const after = apply(char(), [addCondition("off-guard", 1, { against: "opponent" })], { opponentId: "a1" });
        assert.deepEqual(after.effects.find(e => e.slug === "off-guard").against, ["a1"]);
    });

    test("what an action pinned to a condition survives onto the stored effect", () => {
        const after = apply(char(), [addCondition("off-guard", 1, { consumedByIncomingStrike: true })]);
        assert.equal(after.effects.find(e => e.slug === "off-guard").consumedByIncomingStrike, true);
    });
});

describe("committing what the resolver already applied", () => {
    test("turn-relative durations are hydrated on the way in", () => {
        const resolved = { effects: [{ slug: "frightened", value: 1, duration: { type: "endOfNextTurn" } }] };
        const after = commitResolved(char(), resolved, context);
        assert.equal(after.effects[0].duration.actorId, "a1");
    });

    test("a condition the resolver added that grants off-guard updates the ledger", () => {
        const resolved = { effects: [{ slug: "prone", value: 1, duration: { type: "manual" } }] };
        const after = commitResolved(char(), resolved, context);
        assert.deepEqual(after.offGuardSources, ["prone"]);
        assert.ok(slugs(after).includes("off-guard"));
    });

    test("a condition the resolver removed takes its off-guard with it", () => {
        const before = { ...char({ effects: [{ slug: "prone", value: 1, duration: { type: "manual" } }] }), offGuardSources: ["prone"] };
        const after = commitResolved(before, { effects: [] }, context);
        assert.deepEqual(after.offGuardSources, []);
        assert.deepEqual(slugs(after), []);
    });

    test("only the hit points of a resolved creature are kept, not the penalties it was resolved under", () => {
        const before = char({ stats: { currentHealth: 40, maxHealth: 40, tempHP: 5, attributes: { ac: 18 } } });
        const resolved = { ...before, stats: { currentHealth: 30, maxHealth: 40, tempHP: 0, attributes: { ac: 16 } } };
        assert.deepEqual(commitResolved(before, resolved, context).stats,
            { currentHealth: 30, maxHealth: 40, tempHP: 0, attributes: { ac: 18 } });
    });

    test("hydrateEffects leaves an effect with no duration alone", () => {
        assert.deepEqual(hydrateEffects([{ slug: "panache", value: 1 }], context), [{ slug: "panache", value: 1 }]);
    });
});
