import { test } from "node:test";
import assert from "node:assert/strict";
import {
    eligibleStrikeRider, legalityOf, actionCostOf, canSpendActions, canAffordCast,
    gatingFlatChecks, targetFlatChecks, traitSpendKey, REFUSAL,
} from "../../../modules/encounter/legality.js";

/*
    The rules the plan editor and the loop both read. `classFeatures.test.js` next door checks the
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

//--- rider eligibility: the rule the swashbuckler question turns on ---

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

//--- the action economy ---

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

//--- legalityOf, which is what both the editor and the loop call ---

test("legalityOf: a Finisher with no panache is refused, and says which rule refused it", () => {
    const out = legalityOf({
        actor: swashbuckler(), action: { name: "Rapier", type: "weapon" },
        answers: { strikeRider: { optionId: "finisher" } }, weapon: rapier,
    });
    assert.equal(out.ok, false);
    assert.equal(out.code, REFUSAL.RIDER_UNAVAILABLE);
});

test("legalityOf: the same Finisher with panache up is legal and costs one action", () => {
    const out = legalityOf({
        actor: withPanache(), action: { name: "Rapier", type: "weapon" },
        answers: { strikeRider: { optionId: "finisher" } }, weapon: rapier,
    });
    assert.equal(out.ok, true);
    assert.equal(out.cost, 1);
    assert.equal(out.riderOption.id, "finisher");
});

test("legalityOf: Vicious Swing on one action left is refused by the economy, and names the cost", () => {
    const out = legalityOf({
        actor: fighter({ actionsRemaining: [false, false, true] }), action: { name: "Longsword", type: "weapon" },
        answers: { strikeRider: { optionId: "powerAttack" } }, weapon: longsword,
    });
    assert.equal(out.code, REFUSAL.NOT_ENOUGH_ACTIONS);
    assert.match(out.reason, /costs 2 actions/);
});

test("legalityOf: a spell with no slot left is refused on the resource", () => {
    const caster = fighter({ resources: { focus: { max: 0, current: 0 }, slots: { 1: { max: 1, current: 0 } } } });
    const spell = { name: "Magic Missile", category: "spell", rank: 1, traits: [] };
    const out = legalityOf({ actor: caster, action: { name: "Magic Missile", type: "spell" }, module: spell });
    assert.equal(out.code, REFUSAL.MISSING_RESOURCE);
    assert.match(out.reason, /rank 1 slot/);
});

test("legalityOf: a feature action the class does not have is refused", () => {
    const out = legalityOf({
        actor: fighter(), action: { name: "Rage", type: "global_action" },
        module: { name: "Rage", _feature: true },
    });
    assert.equal(out.code, REFUSAL.NO_ACTION);
});

test("legalityOf: a name the catalog does not hold is refused rather than guessed at", () => {
    const out = legalityOf({ actor: fighter(), action: { name: "Greatsword", type: "weapon" }, weapon: null });
    assert.equal(out.code, REFUSAL.NO_SUCH_ACTION);
});

test("legalityOf: a dead actor takes no actions, which is what nothing enforced before", () => {
    const dead = fighter({ stats: { currentHealth: 0, maxHealth: 40 } });
    assert.equal(legalityOf({ actor: dead, action: { name: "Longsword", type: "weapon" }, weapon: longsword }).code, REFUSAL.OUT_OF_FIGHT);
});

test("legalityOf: an action with every target gone is refused", () => {
    const out = legalityOf({ actor: fighter(), action: { name: "Longsword", type: "weapon" }, weapon: longsword, targets: [] });
    assert.equal(out.code, REFUSAL.NO_LEGAL_TARGET);
});

//--- flat checks, read off the effect modules rather than a served copy ---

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
