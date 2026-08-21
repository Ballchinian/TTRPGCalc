import { test } from "node:test";
import assert from "node:assert/strict";
import { hydrateFeatureAction, injectGrants, injectStrikeRider, injectStrikeAugments, spendsFromEffects } from "../../../modules/classFeatures/classFeatureResolution.js";
import rageAction from "../../../modules/classFeatures/featureActions/rage.js";

/*
    Class features add damage to a Strike by rewriting the action before it is resolved: bonus damage
    is appended to the success outcome at 1x and to the critical outcome at 2x, mirroring how the
    weapon's own dice double. Each rider is gated by a condition, a weapon filter, and sometimes by
    it being the first attack of the turn, so most of what follows is about the gates.

    The appended effects are tagged `_classRider` (so formatAction does not also add Strength and
    striking dice to them) and `_augment` (so the recap can say which feature the damage came from).
*/

const actor = (overrides = {}) => ({
    id: "a1",
    name: "Valeros",
    side: "hero",
    mapAttacks: 0,
    effects: [],
    classOption: null,
    stats: { attributes: { str: 4, strHit: 14, dexHit: 12 }, currentHealth: 40, maxHealth: 40 },
    ...overrides,
});

const targetChar = (effects = [], overrides = {}) => ({ id: "t1", name: "Goblin", side: "foe", effects, ...overrides });

//A finesse melee weapon, which qualifies for most of the riders below
const rapier = (overrides = {}) => ({
    name: "Rapier",
    category: "weapon",
    group: "sword",
    traits: [{ name: "attack" }, { name: "finesse" }],
    outcomes: {
        criticalSuccess: { effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 0 }, multiplier: 2 }] },
        success: { effects: [{ type: "damage", damageType: "piercing", number: { numRolled: 1, diceRolled: 6, modifier: 0 }, multiplier: 1 }] },
        failure: { effects: [] },
        criticalFailure: { effects: [] },
    },
    ...overrides,
});

const greatsword = () => rapier({ name: "Greatsword", traits: [{ name: "attack" }] });
const longbow = () => rapier({ name: "Longbow", group: "bow", traits: [{ name: "attack" }, { name: "ranged" }] });

//The rider effects appended to an outcome, ignoring the weapon's own damage
const ridersOn = (module, key) => (module.outcomes[key]?.effects ?? []).filter(e => e._classRider);
const riderFrom = (module, key, source) => ridersOn(module, key).find(e => e._augment?.source === source);

//--- Conditions that add Strike damage ---

test("injectStrikeAugments: Rage adds its damage to a hit and doubles it on a critical", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2, duration: { type: "manual" } }] });
    const out = injectStrikeAugments(rapier(), raging, [targetChar()]);

    const onHit = riderFrom(out, "success", "rage");
    assert.deepEqual(onHit.number, { numRolled: 0, diceRolled: 1, modifier: 2 }, "a flat 2, expressed as a modifier with no dice");
    assert.equal(onHit.damageType, "piercing", "damageType 'same' follows the weapon");
    assert.equal(onHit.multiplier, undefined, "a plain hit applies it once");
    assert.deepEqual(onHit._augment, { source: "rage", label: "Rage" });

    assert.equal(riderFrom(out, "criticalSuccess", "rage").multiplier, 2);
});

test("injectStrikeAugments: a miss gains nothing", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    const out = injectStrikeAugments(rapier(), raging, [targetChar()]);
    assert.deepEqual(ridersOn(out, "failure"), []);
    assert.deepEqual(ridersOn(out, "criticalFailure"), []);
});

test("injectStrikeAugments: the rider is tagged so the weapon's own bonuses are not added to it", () => {
    //Without _classRider, formatAction would add Strength and striking dice to the bonus damage too
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    assert.equal(riderFrom(injectStrikeAugments(rapier(), raging, [targetChar()]), "success", "rage")._classRider, true);
});

test("injectStrikeAugments: Rage does not apply to a ranged weapon", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    assert.deepEqual(ridersOn(injectStrikeAugments(longbow(), raging, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: Rage damage is halved on an agile weapon", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 5 }] });
    const shortsword = rapier({ name: "Shortsword", traits: [{ name: "attack" }, { name: "agile" }] });
    //Halving rounds down, so 5 becomes 2
    assert.equal(riderFrom(injectStrikeAugments(shortsword, raging, [targetChar()]), "success", "rage").number.modifier, 2);
    //The same rage on a non-agile weapon keeps the whole amount
    assert.equal(riderFrom(injectStrikeAugments(rapier(), raging, [targetChar()]), "success", "rage").number.modifier, 5);
});

test("injectStrikeAugments: rage damage of 1 halves away to nothing on an agile weapon", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 1 }] });
    const shortsword = rapier({ name: "Shortsword", traits: [{ name: "attack" }, { name: "agile" }] });
    assert.deepEqual(ridersOn(injectStrikeAugments(shortsword, raging, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: a condition with no damage stored adds nothing", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 0 }] });
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), raging, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: Arcane Cascade is melee-only and deals force, not the weapon's type", () => {
    const magus = actor({ effects: [{ slug: "arcane-cascade", value: 1 }] });
    const cascade = riderFrom(injectStrikeAugments(rapier(), magus, [targetChar()]), "success", "arcane-cascade");
    //A resistance to piercing must not also blunt the stance damage
    assert.equal(cascade.damageType, "force");
    assert.deepEqual(ridersOn(injectStrikeAugments(longbow(), magus, [targetChar()]), "success"), []);
});

test("injectStrikeAugments: Arcane Cascade takes the damage type named on the sheet", () => {
    //PF2e follows the magus's most recent spell; the sheet stands in for the spell history
    const magus = actor({
        effects: [{ slug: "arcane-cascade", value: 1 }],
        classOption: { feature: "magus", config: { cascadeDamage: 1, cascadeDamageType: "Cold" } },
    });
    const cascade = riderFrom(injectStrikeAugments(rapier(), magus, [targetChar()]), "success", "arcane-cascade");
    assert.equal(cascade.damageType, "Cold");
});

test("injectStrikeAugments: a damage type the sheet cannot have produced falls back to force", () => {
    //config is a free-form map, so a word nothing recognises must not reach the log as a damage type
    const magus = actor({
        effects: [{ slug: "arcane-cascade", value: 1 }],
        classOption: { feature: "magus", config: { cascadeDamageType: "kindness" } },
    });
    const cascade = riderFrom(injectStrikeAugments(rapier(), magus, [targetChar()]), "success", "arcane-cascade");
    assert.equal(cascade.damageType, "force");
});

test("injectStrikeAugments: Courageous Anthem adds its flat point to any Strike", () => {
    const inspired = actor({ effects: [{ slug: "inspired-courage", value: 1 }] });
    const rider = riderFrom(injectStrikeAugments(greatsword(), inspired, [targetChar()]), "success", "inspired-courage");
    assert.deepEqual(rider.number, { numRolled: 0, diceRolled: 1, modifier: 1 });
    assert.equal(rider.category, "status");
    assert.equal(rider._augment.label, "Inspire Courage");
});

test("injectStrikeAugments: a dice-valued condition adds that many dice, not that much damage", () => {
    //Devise a Stratagem stores the number of d6, so a value of 2 is 2d6 rather than a flat 2
    const devised = actor({ effects: [{ slug: "devised", value: 2 }] });
    const rider = riderFrom(injectStrikeAugments(rapier(), devised, [targetChar()]), "success", "devised");
    assert.deepEqual(rider.number, { numRolled: 2, diceRolled: 6, modifier: 0 });
    assert.equal(rider.category, "precision");
});

test("injectStrikeAugments: several conditions each add their own attributable rider", () => {
    const both = actor({ effects: [{ slug: "rage", value: 2 }, { slug: "inspired-courage", value: 1 }] });
    const riders = ridersOn(injectStrikeAugments(rapier(), both, [targetChar()]), "success");
    assert.equal(riders.length, 2);
    assert.deepEqual(riders.map(r => r._augment.source).sort(), ["inspired-courage", "rage"]);
});

test("injectStrikeAugments: leaves anything that is not a weapon alone", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    const spell = rapier({ category: "spell" });
    assert.equal(injectStrikeAugments(spell, raging, [targetChar()]), spell);
});

//--- Riders gated by the target rather than the actor ---

test("injectStrikeAugments: Sneak Attack applies only against an off-guard target", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);

    const applied = riderFrom(injectStrikeAugments(rapier(), rogue, [offGuard]), "success", "off-guard");
    assert.deepEqual(applied.number, { numRolled: 1, diceRolled: 6, modifier: 0 });
    assert.equal(applied.category, "precision");
    assert.equal(applied._augment.label, "Sneak Attack");

    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [targetChar()]), "success"), [], "a target on guard gives nothing");
});

test("injectStrikeAugments: Sneak Attack needs a qualifying weapon", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);
    //A greatsword is neither agile, finesse, nor ranged
    assert.deepEqual(ridersOn(injectStrikeAugments(greatsword(), rogue, [offGuard]), "success"), []);
    //A bow qualifies on the ranged clause
    assert.ok(riderFrom(injectStrikeAugments(longbow(), rogue, [offGuard]), "success", "off-guard"));
});

test("injectStrikeAugments: a target-gated rider is skipped when the Strike is not single-target", () => {
    //With several targets there is no single creature whose condition could gate it
    const rogue = actor({ classOption: { feature: "rogue", config: { sneakDice: { numRolled: 1, diceRolled: 6 } } } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);
    const second = targetChar([{ slug: "off-guard", value: 1 }], { id: "t2", name: "Kobold" });
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [offGuard, second]), "success"), []);
});

test("injectStrikeAugments: the Ranger's precision edge lands on any Strike until one hits", () => {
    const ranger = mapAttacks => actor({
        mapAttacks,
        classOption: { feature: "ranger", config: { precisionDie: { numRolled: 1, diceRolled: 8 } } },
    });
    const prey = targetChar([{ slug: "hunted-prey", value: 1 }]);

    const first = riderFrom(injectStrikeAugments(rapier(), ranger(0), [prey]), "success", "hunted-prey");
    assert.deepEqual(first.number, { numRolled: 1, diceRolled: 8, modifier: 0 });
    //PF2e is "the first time you hit", so a missed opening Strike keeps the die for the next swing
    const second = riderFrom(injectStrikeAugments(rapier(), ranger(1), [prey]), "success", "hunted-prey");
    assert.deepEqual(second.number, { numRolled: 1, diceRolled: 8, modifier: 0 }, "a later attack still gets it");
    //The effect names the rider it spends, so a landed Strike can retire it for the rest of the turn
    assert.equal(first._spends, "precisionEdge");
});

test("injectStrikeAugments: the precision edge is gone once a Strike has already spent it", () => {
    const spentRanger = actor({
        mapAttacks: 1,
        spentRiders: ["precisionEdge"],
        classOption: { feature: "ranger", config: { precisionDie: { numRolled: 1, diceRolled: 8 } } },
    });
    const prey = targetChar([{ slug: "hunted-prey", value: 1 }]);
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), spentRanger, [prey]), "success"), []);
});

test("spendsFromEffects: names each once-per-turn rider a landed Strike retires, once", () => {
    assert.deepEqual(spendsFromEffects([
        { _spends: "precisionEdge" }, { type: "damage" }, { _spends: "precisionEdge" },
    ]), ["precisionEdge"]);
    assert.deepEqual(spendsFromEffects(undefined), []);
});

test("injectStrikeAugments: a rider with nothing configured is skipped rather than adding zero", () => {
    const rogue = actor({ classOption: { feature: "rogue", config: {} } });
    const offGuard = targetChar([{ slug: "off-guard", value: 1 }]);
    assert.deepEqual(ridersOn(injectStrikeAugments(rapier(), rogue, [offGuard]), "success"), []);
});

//--- Inner Upheaval, whose two halves have to leave together ---

test("injectStrikeAugments: Inner Upheaval names itself for consumption by the Strike it buys", () => {
    const monk = actor({ effects: [{ slug: "inner-upheaval", value: 1, duration: { type: "currentTurn" } }] });
    const out = injectStrikeAugments(rapier(), monk, [targetChar()]);
    assert.deepEqual(riderFrom(out, "success", "inner-upheaval").number, { numRolled: 1, diceRolled: 6, modifier: 0 });
    //The +1 status attack bonus rides the same condition, so both go when the Strike is made
    assert.deepEqual(out.consumesConditions, ["inner-upheaval"]);
});

test("injectStrikeAugments: a condition nothing consumes leaves the action unmarked", () => {
    const raging = actor({ effects: [{ slug: "rage", value: 2 }] });
    assert.equal(injectStrikeAugments(rapier(), raging, [targetChar()]).consumesConditions, undefined);
});

//--- Devise a Stratagem, which changes the attack roll as well as the damage ---

const devised = (extra = {}) => actor({ effects: [{ slug: "devised", value: 2, ...extra }] });

test("injectStrikeAugments: Strategic Strike needs an agile or finesse weapon", () => {
    const rider = riderFrom(injectStrikeAugments(rapier(), devised(), [targetChar()]), "success", "devised");
    assert.deepEqual(rider.number, { numRolled: 2, diceRolled: 6, modifier: 0 });
    assert.equal(rider.category, "precision");
    //A greatsword is neither agile nor finesse, so it gets neither the dice nor the substitution
    const plain = injectStrikeAugments(greatsword(), devised(), [targetChar()]);
    assert.deepEqual(ridersOn(plain, "success"), []);
    assert.equal(plain.attackStatOverride, undefined);
});

test("injectStrikeAugments: a devised Strike offers Intelligence in place of its usual attack stat", () => {
    assert.equal(injectStrikeAugments(rapier(), devised(), [targetChar()]).attackStatOverride, "intHit");
});

test("injectStrikeAugments: the d20 rolled when the stratagem was devised rides along", () => {
    const out = injectStrikeAugments(rapier(), devised({ preRolledAttack: 17 }), [targetChar()]);
    assert.equal(out.attackRollOverride, 17);
    //Without one stored (avg and choose never roll a die) the Strike rolls for itself
    assert.equal(injectStrikeAugments(rapier(), devised(), [targetChar()]).attackRollOverride, undefined);
});

test("injectStrikeAugments: the Strike that uses the stratagem spends it", () => {
    //Otherwise the pre-rolled d20 and the Intelligence substitution ride every later swing of the turn
    assert.deepEqual(injectStrikeAugments(rapier(), devised(), [targetChar()]).consumesConditions, ["devised"]);
});

test("injectStrikeAugments: a Strike the stratagem never reached does not spend it", () => {
    //A greatsword is neither agile nor finesse, so swinging one leaves the stratagem for the rapier
    assert.equal(injectStrikeAugments(greatsword(), devised(), [targetChar()]).consumesConditions, undefined);
});

//--- The chosen rider (Swashbuckler) ---

const swashbuckler = (overrides = {}) => actor({
    effects: [{ slug: "panache", value: 1, duration: { type: "manual" } }],
    classOption: { feature: "swashbuckler", style: "gymnast", config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } } },
    ...overrides,
});

test("injectStrikeRider: Precise Strike adds its configured damage while panache is held", () => {
    const out = injectStrikeRider(rapier(), swashbuckler(), { optionId: "preciseStrike" });
    const rider = riderFrom(out, "success", "panache");
    assert.deepEqual(rider.number, { numRolled: 0, diceRolled: 1, modifier: 2 });
    assert.equal(rider.category, "precision");
    assert.equal(rider._augment.label, "Precise Strike");
    assert.equal(riderFrom(out, "criticalSuccess", "panache").multiplier, 2);
});

test("injectStrikeRider: a Finisher uses the configured dice instead", () => {
    const rider = riderFrom(injectStrikeRider(rapier(), swashbuckler(), { optionId: "finisher" }), "success", "panache");
    assert.deepEqual(rider.number, { numRolled: 2, diceRolled: 6, modifier: 0 });
    assert.equal(rider._augment.label, "Precise Strike Finisher");
});

test("injectStrikeRider: without panache there is no rider to add", () => {
    const noPanache = swashbuckler({ effects: [] });
    assert.deepEqual(ridersOn(injectStrikeRider(rapier(), noPanache, { optionId: "preciseStrike" }), "success"), []);
});

test("injectStrikeRider: an agile melee weapon qualifies even without finesse", () => {
    //PF2e reads "an agile or finesse melee weapon", so a light hammer earns Precise Strike too
    const lightHammer = rapier({ name: "Light Hammer", group: "hammer", traits: [{ name: "attack" }, { name: "agile" }] });
    const out = injectStrikeRider(lightHammer, swashbuckler(), { optionId: "preciseStrike" });
    assert.equal(riderFrom(out, "success", "panache").number.modifier, 2);
});

test("injectStrikeRider: the weapon still has to qualify", () => {
    //Precise Strike wants a finesse melee weapon, or an agile/finesse brawling one
    assert.deepEqual(ridersOn(injectStrikeRider(greatsword(), swashbuckler(), { optionId: "preciseStrike" }), "success"), []);
});

test("injectStrikeRider: choosing a normal Strike adds nothing", () => {
    const weapon = rapier();
    assert.equal(injectStrikeRider(weapon, swashbuckler(), { optionId: "normal" }), weapon);
});

test("injectStrikeRider: no choice, an unknown choice, or a non-weapon all leave the action alone", () => {
    const weapon = rapier();
    assert.equal(injectStrikeRider(weapon, swashbuckler(), null), weapon);
    assert.equal(injectStrikeRider(weapon, swashbuckler(), { optionId: "nonsense" }), weapon);
    const spell = rapier({ category: "spell" });
    assert.equal(injectStrikeRider(spell, swashbuckler(), { optionId: "preciseStrike" }), spell);
});

test("injectStrikeRider: a character with no class option gets no rider", () => {
    const weapon = rapier();
    assert.equal(injectStrikeRider(weapon, actor(), { optionId: "preciseStrike" }), weapon);
});

test("a chosen rider and a passive augment both apply to the same Strike", () => {
    //A raging swashbuckler is unlikely, but the two pipelines must not overwrite each other
    const both = swashbuckler({ effects: [{ slug: "panache", value: 1 }, { slug: "rage", value: 2 }] });
    const out = injectStrikeAugments(injectStrikeRider(rapier(), both, { optionId: "preciseStrike" }), both, [targetChar()]);
    const sources = ridersOn(out, "success").map(r => r._augment.source).sort();
    assert.deepEqual(sources, ["panache", "rage"]);
});

//--- Actions that grant a condition on their outcome ---

test("injectGrants: a bravado action grants panache on the outcomes that call for it", () => {
    const trip = {
        outcomes: {
            criticalSuccess: { effects: [] },
            success: { effects: [] },
            failure: { effects: [] },
            criticalFailure: { effects: [] },
        },
    };
    const out = injectGrants(trip, "Trip", swashbuckler());
    const granted = key => out.outcomes[key].effects.find(e => e.condition === "panache");
    assert.deepEqual(granted("success"), { type: "addCondition", condition: "panache", target: "activeActor", duration: { type: "manual" } });
    assert.ok(granted("criticalSuccess"));
    assert.equal(granted("failure"), undefined, "failing to trip earns nothing");
    assert.equal(granted("criticalFailure"), undefined);
});

test("injectGrants: an action outside the chosen style grants nothing", () => {
    //Bon Mot is the Wit style's bravado action, not the Gymnast's
    const module = { outcomes: { success: { effects: [] }, criticalSuccess: { effects: [] }, failure: { effects: [] }, criticalFailure: { effects: [] } } };
    assert.equal(injectGrants(module, "Bon Mot", swashbuckler()), module);
});

test("injectGrants: a class with no grant of its own is untouched", () => {
    const module = { outcomes: { success: { effects: [] }, criticalSuccess: { effects: [] }, failure: { effects: [] }, criticalFailure: { effects: [] } } };
    const barbarian = actor({ classOption: { feature: "barbarian", config: { rageDamage: 2 } } });
    assert.equal(injectGrants(module, "Trip", barbarian), module);
    assert.equal(injectGrants(module, "Trip", actor()), module);
});

//--- Per-character numbers filled into a shared action template ---

test("hydrateFeatureAction: fills the character's own figures into the Rage action", () => {
    const classOption = { feature: "barbarian", config: { rageDamage: 3, rageTempHP: 15 } };
    const out = hydrateFeatureAction(rageAction, classOption);
    assert.equal(out.effects.find(e => e.type === "addCondition").adjustBy, 3);
    assert.equal(out.effects.find(e => e.type === "tempHP").value, 15);
    //The template itself must survive for the next character to use
    assert.equal(rageAction.effects[0].adjustBy, "$rageDamage");
});

test("hydrateFeatureAction: an unconfigured figure resolves to zero rather than staying a token", () => {
    const out = hydrateFeatureAction(rageAction, { feature: "barbarian", config: {} });
    assert.equal(out.effects.find(e => e.type === "tempHP").value, 0);
});

test("hydrateFeatureAction: leaves nested fields such as duration alone", () => {
    const out = hydrateFeatureAction(rageAction, { feature: "barbarian", config: { rageDamage: 3, rageTempHP: 15 } });
    assert.deepEqual(out.effects.find(e => e.type === "addCondition").duration, { type: "manual" });
});

test("hydrateFeatureAction: fills outcome-based actions as well as effect lists", () => {
    const module = {
        name: "Overdrive",
        outcomes: {
            success: { effects: [{ type: "addCondition", condition: "overdrive", adjustBy: "$overdriveDamage" }] },
            failure: { effects: [] },
        },
    };
    const out = hydrateFeatureAction(module, { feature: "inventor", config: { overdriveDamage: 4 } });
    assert.equal(out.outcomes.success.effects[0].adjustBy, 4);
});
