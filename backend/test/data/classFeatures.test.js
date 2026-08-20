import { test } from "node:test";
import assert from "node:assert/strict";
import { CLASS_FEATURES, getFeatureActions, getAutoRiders, getStrikeRider, featureFocusPoints } from "../../data/classFeatures.js";
import { featureActions } from "../../modules/classFeatures/featureActions/featureActions.js";
import { actionModules } from "../../modules/actions/actionModules/actionModules.js";
import { effectModules } from "../../modules/effects/effectModules/effectModules.js";
import { hydrateFeatureAction, injectStrikeRider } from "../../modules/classFeatures/classFeatureResolution.js";

/*
    The registry is the claim that every class is supported at its simplest. A class listed here whose
    action or condition does not exist is worse than one left out: it shows up in the picker, is chosen,
    and then does nothing at all.
*/

//Every PF2e core class the app claims an entry for
const CLASSES = [
    "alchemist", "barbarian", "bard", "champion", "cleric", "druid", "fighter", "gunslinger",
    "investigator", "inventor", "kineticist", "magus", "monk", "oracle", "psychic", "ranger",
    "rogue", "sorcerer", "summoner", "swashbuckler", "thaumaturge", "witch", "wizard",
];

test("CLASS_FEATURES: every class has an entry", () => {
    assert.deepEqual(CLASSES.filter(c => !CLASS_FEATURES[c]), []);
});

test("CLASS_FEATURES: every entry has a label and something to offer", () => {
    for (const [id, feature] of Object.entries(CLASS_FEATURES)) {
        assert.ok(feature.label, `${id} has no label`);
        const offers = feature.grantsActions?.length || feature.autoRiders?.length
            || feature.strikeRider || feature.styles || feature.focusPoints;
        assert.ok(offers, `${id} offers nothing, so choosing it would do nothing`);
    }
});

test("CLASS_FEATURES: every granted action exists as a module", () => {
    for (const [id, feature] of Object.entries(CLASS_FEATURES)) {
        for (const name of feature.grantsActions ?? []) {
            assert.ok(featureActions[name], `${id} grants "${name}", which is not a registered action`);
        }
    }
});

test("CLASS_FEATURES: every bravado action exists, as a feature action or a global one", () => {
    //A style listing an action nothing registers offers a panache route the resolver rejects as unknown
    for (const [id, feature] of Object.entries(CLASS_FEATURES)) {
        const styleNames = Object.values(feature.styles ?? {}).flatMap(st => st.bravadoActions ?? []);
        for (const name of [...(feature.bravadoActions ?? []), ...styleNames]) {
            assert.ok(featureActions[name] || actionModules[name], `${id} offers "${name}", which is not a registered action`);
        }
    }
});

test("CLASS_FEATURES: every swashbuckler style gains panache from Tumble Through", () => {
    for (const style of Object.keys(CLASS_FEATURES.swashbuckler.styles)) {
        const actions = getFeatureActions({ feature: "swashbuckler", style });
        assert.ok(actions.includes("Tumble Through"), `${style} cannot Tumble Through for panache`);
    }
});

test("CLASS_FEATURES: every condition a rider waits on exists", () => {
    for (const [id, feature] of Object.entries(CLASS_FEATURES)) {
        const needed = [
            feature.strikeRider?.requiresCondition,
            feature.grantOnOutcome?.condition,
            ...(feature.autoRiders ?? []).flatMap(r => [r.requiresCondition, r.requiresTargetCondition]),
        ].filter(Boolean);
        for (const slug of needed) {
            assert.ok(effectModules[slug], `${id} waits on "${slug}", which is not a registered effect`);
        }
    }
});

test("CLASS_FEATURES: every config field a rider reads is declared on the class", () => {
    for (const [id, feature] of Object.entries(CLASS_FEATURES)) {
        const declared = new Set((feature.configFields ?? []).map(f => f.key));
        const read = [
            ...(feature.autoRiders ?? []).map(r => r.damage?.from),
            ...(feature.strikeRider?.options ?? []).map(o => o.damage?.from),
        ].filter(Boolean);
        for (const key of read) {
            assert.ok(declared.has(key), `${id} reads config "${key}", which nothing lets the player set`);
        }
    }
});

test("featureFocusPoints: the classes that cast focus spells come with a pool, the martial ones do not", () => {
    assert.equal(featureFocusPoints("wizard"), 1);
    assert.equal(featureFocusPoints("monk"), 1);
    assert.equal(featureFocusPoints("fighter"), 0);
    assert.equal(featureFocusPoints("rogue"), 0);
    assert.equal(featureFocusPoints("nobody"), 0);
});

test("getFeatureActions: a class hands over exactly the actions it grants", () => {
    assert.deepEqual(getFeatureActions({ feature: "monk" }), ["Inner Upheaval"]);
    assert.deepEqual(getFeatureActions({ feature: "wizard" }), [], "a focus pool grants no action of its own");
});

//--- The two new shapes the added classes needed ---

test("hydrateFeatureAction: a dice config field fills a number slot", () => {
    const action = { effects: [{ type: "healing", number: "$fontHealDice" }] };
    const out = hydrateFeatureAction(action, { config: { fontHealDice: { numRolled: 2, diceRolled: 8 } } });
    assert.deepEqual(out.effects[0].number, { modifier: 0, numRolled: 2, diceRolled: 8 });
});

test("hydrateFeatureAction: a plain number in a dice slot becomes a flat amount", () => {
    const action = { effects: [{ type: "healing", number: "$layOnHandsHeal" }] };
    const out = hydrateFeatureAction(action, { config: { layOnHandsHeal: 6 } });
    assert.deepEqual(out.effects[0].number, { numRolled: 0, diceRolled: 1, modifier: 6 });
});

test("hydrateFeatureAction: a word config field keeps its word instead of being read as zero", () => {
    const action = { outcomes: { success: { effects: [{ type: "damage", damageType: "$blastElement", number: "$blastDice" }] } } };
    const out = hydrateFeatureAction(action, { config: { blastElement: "cold", blastDice: { numRolled: 1, diceRolled: 8 } } });
    assert.equal(out.outcomes.success.effects[0].damageType, "cold");
});

test("injectStrikeRider: a rider with no condition is open on any swing of the turn", () => {
    const rider = getStrikeRider({ feature: "fighter" });
    assert.ok(rider, "fighter has a strike rider");
    assert.equal(rider.requiresCondition, undefined, "nothing gates Vicious Swing");

    const greatsword = {
        name: "Greatsword", category: "weapon", group: "sword", traits: [{ name: "attack" }],
        outcomes: {
            success: { effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 12, modifier: 0 } }] },
            criticalSuccess: { effects: [] }, failure: { effects: [] }, criticalFailure: { effects: [] },
        },
    };
    const classOption = { feature: "fighter", config: { powerAttackDice: { numRolled: 1, diceRolled: 8 } } };
    const opening = { id: "a", name: "Valeros", mapAttacks: 0, effects: [], classOption };
    const later = { ...opening, mapAttacks: 1 };

    const first = injectStrikeRider(greatsword, opening, { optionId: "powerAttack" });
    assert.equal(first.outcomes.success.effects.length, 2, "the extra die is appended on the opening swing");
    //Strike then Vicious Swing is a legal three-action turn, so the rider survives a spent attack
    const second = injectStrikeRider(greatsword, later, { optionId: "powerAttack" });
    assert.equal(second.outcomes.success.effects.length, 2, "and on a later one too");
    assert.equal(first.mapCost, 2, "and it charges two attacks against the MAP");
});

test("getAutoRiders: the gunslinger bonus only reaches a firearm or a crossbow", () => {
    const [rider] = getAutoRiders({ feature: "gunslinger" });
    assert.deepEqual(rider.weaponFilter, [{ group: "firearm" }, { group: "crossbow" }]);
});
