import { test } from "node:test";
import assert from "node:assert/strict";
import {
    eligibleStrikeRider, actionCostOf, canSpendActions, canAffordCast,
    gatingFlatChecks, targetFlatChecks, traitSpendKey,
} from "../../../modules/encounter/legality.ts";

/*
    `classFeatures.test.js` next door checks the
    registry's shape; these check what it decides, which is the half that can drift without anything
    looking broken.
*/

const swashbuckler = (overrides = {}) => ({
    id: "a1", name: "Swash", side: "hero",
    classOption: { feature: "swashbuckler", style: "braggart", config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } } },
    effects: [], spentRiders: [], mapAttacks: 0,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40 },
    ...overrides,
});

const fighter = (overrides = {}) => ({
    id: "a2", name: "Fighter", side: "hero",
    classOption: { feature: "fighter", config: { powerAttackDice: { numRolled: 1, diceRolled: 8 } } },
    effects: [], spentRiders: [], mapAttacks: 0,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40 },
    ...overrides,
});

const withPanache = (overrides = {}) =>
    swashbuckler({ effects: [{ slug: "panache", value: 1, duration: { type: "manual" } }], ...overrides });

const rapier = { name: "Rapier", category: "weapon", group: "sword", traits: [{ name: "attack" }, { name: "finesse" }] };
const longsword = { name: "Longsword", category: "weapon", group: "sword", traits: [{ name: "attack" }] };
const bow = { name: "Shortbow", category: "weapon", group: "bow", traits: [{ name: "attack" }] };

const optionIds = (rider) => (rider?.options ?? []).map(o => o.id);

test("eligibleStrikeRider: no panache means no choice to put to anyone", () => {
    assert.equal(eligibleStrikeRider(swashbuckler(), rapier), null);
});

test("eligibleStrikeRider: panache opens Precise Strike and the Finisher", () => {
    assert.deepEqual(optionIds(eligibleStrikeRider(withPanache(), rapier)), ["preciseStrike", "normal", "finisher"]);
});

test("eligibleStrikeRider: a weapon the filter rejects gets no rider at all", () => {
    //The swashbuckler's filter wants an agile or finesse melee weapon, which a bow is not
    assert.equal(eligibleStrikeRider(withPanache(), bow), null);
});

test("eligibleStrikeRider: the fighter's is always open, because nothing gates it", () => {
    assert.deepEqual(optionIds(eligibleStrikeRider(fighter(), longsword)), ["normal", "powerAttack"]);
});

test("eligibleStrikeRider: a spent flourish is shown with its reason rather than dropped", () => {
    const spent = fighter({ spentRiders: [traitSpendKey("flourish")] });
    const option = eligibleStrikeRider(spent, longsword).options.find(o => o.id === "powerAttack");
    assert.match(option.spentReason, /one flourish action per turn/);
});

test("eligibleStrikeRider: a class with no rider is never asked", () => {
    assert.equal(eligibleStrikeRider({ classOption: { feature: "rogue" }, effects: [] }, longsword), null);
});

test("actionCostOf: a rider's own cost replaces the Strike's", () => {
    assert.equal(actionCostOf({ weapon: longsword }), 1);
    assert.equal(actionCostOf({ weapon: longsword, riderOption: { actionCost: 2 } }), 2);
});

test("actionCostOf: a reaction costs none of the turn's three", () => {
    assert.equal(actionCostOf({ module: { actionCost: "reaction" } }), 0);
});

test("canSpendActions: counts what is left rather than what there was", () => {
    assert.equal(canSpendActions(fighter({ actionsRemaining: [false, false, true] }), 2), false);
    assert.equal(canSpendActions(fighter({ actionsRemaining: [false, false, true] }), 1), true);
});

test("canAffordCast: an untracked pool never stops anyone", () => {
    assert.equal(canAffordCast({ resources: undefined }, { kind: "slot", rank: 1 }), true);
});

test("gatingFlatChecks: grabbed puts a check on a spell, because casting is manipulate", () => {
    const grabbed = fighter({ effects: [{ slug: "grabbed", value: 1 }] });
    const checks = gatingFlatChecks(grabbed, "spell", []);
    assert.equal(checks.length, 1);
    assert.equal(checks[0].source, "grabbed");
});

test("gatingFlatChecks: stupefied's DC scales with its value", () => {
    const low = gatingFlatChecks(fighter({ effects: [{ slug: "stupefied", value: 1 }] }), "spell", []);
    const high = gatingFlatChecks(fighter({ effects: [{ slug: "stupefied", value: 3 }] }), "spell", []);
    assert.ok(high[0].dc > low[0].dc, "a deeper stupefied should be harder to cast through");
});

test("gatingFlatChecks: a weapon Strike is not a manipulate action", () => {
    assert.deepEqual(gatingFlatChecks(fighter({ effects: [{ slug: "grabbed", value: 1 }] }), "weapon", []), []);
});

test("targetFlatChecks: only the hardest of a target's several is rolled", () => {
    const foggy = { id: "t1", side: "foe", name: "Goblin", effects: [{ slug: "concealed", value: 1 }, { slug: "hidden", value: 1 }] };
    const checks = targetFlatChecks([foggy]);
    assert.equal(checks.length, 1);
    assert.equal(checks[0].source, "hidden", "hidden is DC 11 against concealed's 5");
});

test("targetFlatChecks: a condition aimed at one creature is not rolled by everyone else", () => {
    const hiddenFromOne = { id: "t1", side: "foe", name: "Goblin", effects: [{ slug: "hidden", value: 1, against: ["a9"] }] };
    assert.deepEqual(targetFlatChecks([hiddenFromOne], "a1"), []);
    assert.equal(targetFlatChecks([hiddenFromOne], "a9").length, 1);
});
