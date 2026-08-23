import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveActionHelper } from "../../../modules/resolveActionHelper/resolveActionHelper.js";

/*
    The whole resolution path end to end: bonuses, the roll, damage against the target's defences,
    conditions with their provenance, and the figures handed back to the frontend. The unit tests
    around it cover each stage in isolation; these check the stages still line up once joined.

    The sample Strike is 1d8 plus a Strength modifier of 4 (average 8) at +14 against AC 22, which
    gives an expected multiplier of 0.8 and so 6 damage in avg mode.
*/

const actor = (overrides = {}) => ({
    id: "a1",
    name: "Valeros",
    side: "hero",
    mapAttacks: 0,
    effects: [],
    immunities: [],
    resistances: [],
    weaknesses: [],
    stats: {
        attributes: { ac: 18, dc: 24, hp: 40, str: 4, strHit: 14, dexHit: 9 },
        saves: { fortitude: 8, reflex: 7, will: 6 },
        perception: 5,
        skills: { athletics: 12, acrobatics: 6 },
        currentHealth: 40,
        maxHealth: 40,
    },
    ...overrides,
});

const target = (overrides = {}) => ({
    id: "t1",
    sourceID: "src-t1",
    name: "Goblin",
    side: "foe",
    effects: [],
    immunities: [],
    resistances: [],
    weaknesses: [],
    stats: {
        attributes: { ac: 22, dc: 20, hp: 60, str: 2, strHit: 10, dexHit: 8 },
        saves: { fortitude: 11, reflex: 9, will: 13 },
        perception: 7,
        skills: { athletics: 8, acrobatics: 10 },
        currentHealth: 60,
        maxHealth: 60,
    },
    ...overrides,
});

const strike = (overrides = {}) => ({
    name: "Longsword",
    type: "roll",
    category: "weapon",
    targetType: "single",
    traits: [{ name: "attack" }],
    check: { actorStat: "strHit", targetStat: "ac" },
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 2 }] },
        success: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 1 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
    ...overrides,
});

const resolve = (mode, a, targets, actionData, options = {}) =>
    resolveActionHelper(a, targets, { actionData }, mode, {}, {}, options);

const hpOf = result => result.updatedTargetCharacters[0].stats.currentHealth;

//--- One-sided conditions through the whole path ---

test("resolveActionHelper: an off-guard aimed at this attacker lowers the AC it rolls against", () => {
    const feinted = target({ effects: [{ slug: "off-guard", value: 1, against: ["a1"], duration: { type: "manual" } }] });
    //AC 22 becomes 20 for a1, so a +14 Strike gains two points of expected damage
    const aimed = resolve("avg", actor(), [feinted], strike());
    const elsewhere = resolve("avg", actor({ id: "a2" }), [feinted], strike());
    assert.ok(hpOf(aimed) < hpOf(elsewhere), "the feinter should be hitting more often than a bystander");
});

test("resolveActionHelper: a Strike spends the off-guard that was bought against it", () => {
    const feinted = target({ effects: [{ slug: "off-guard", value: 1, against: ["a1"], consumedByIncomingStrike: true, duration: { type: "manual" } }] });
    const spender = strike({ consumesTargetConditions: [{ targetId: "t1", slug: "off-guard" }] });
    assert.deepEqual(resolve("avg", actor(), [feinted], spender).updatedTargetCharacters[0].effects, []);
});

//--- Being unseen, which makes the creature you attack off-guard to you ---

test("resolveActionHelper: a hidden attacker's target is off-guard to it", () => {
    const sneak = actor({ effects: [{ slug: "hidden", value: 1, duration: { type: "manual" } }] });
    //AC 22 becomes 20 against this attacker, so the same Strike lands harder
    assert.ok(hpOf(resolve("avg", sneak, [target()], strike())) < hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: the off-guard of being unseen is never left on the target", () => {
    const sneak = actor({ effects: [{ slug: "undetected", value: 1, duration: { type: "manual" } }] });
    //It belongs to the pair, not to the creature: nothing should settle on the goblin's card
    assert.deepEqual(resolve("avg", sneak, [target()], strike()).updatedTargetCharacters[0].effects, []);
});

test("resolveActionHelper: only the creatures named as unable to see you are off-guard", () => {
    const sneak = actor({ effects: [{ slug: "hidden", value: 1, against: ["t2"], duration: { type: "manual" } }] });
    //t1 can see this attacker, so its AC is untouched
    assert.equal(hpOf(resolve("avg", sneak, [target()], strike())), hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: a real off-guard applied while unseen still lands on the target", () => {
    //The derived one must not look like an existing application and swallow the one being applied
    const sneak = actor({ effects: [{ slug: "hidden", value: 1, duration: { type: "manual" } }] });
    const applyOffGuard = { text: "", effects: [
        { type: "addCondition", condition: "off-guard", target: "targetCharacters", duration: { type: "manual" } },
    ]};
    const applier = strike({ outcomes: { ...strike().outcomes, success: applyOffGuard, criticalSuccess: applyOffGuard } });
    //AC 1 against +14: every roll of the die is a hit, so the condition is always applied
    const easy = target({ stats: { ...target().stats, attributes: { ...target().stats.attributes, ac: 1 } } });
    const stuck = resolve("luck", sneak, [easy], applier).updatedTargetCharacters[0].effects;
    assert.deepEqual(stuck.map(e => e.slug), ["off-guard"], "the applied one is kept");
    assert.ok(!stuck.some(e => e._derived), "and it is the real one, not the derived one");
});

//--- Conditions a Strike consumes outright ---

test("resolveActionHelper: a condition the Strike consumes is gone whether it hit or missed", () => {
    const monk = actor({ effects: [{ slug: "inner-upheaval", value: 1, duration: { type: "currentTurn" } }] });
    const spender = strike({ consumesConditions: ["inner-upheaval"] });
    assert.deepEqual(resolve("avg", monk, [target()], spender).updatedActiveActor.effects, []);
    //An AC nothing can reach: the Strike still spent the condition
    const tough = target({ stats: { ...target().stats, attributes: { ...target().stats.attributes, ac: 40 } } });
    assert.deepEqual(resolve("avg", monk, [tough], spender).updatedActiveActor.effects, []);
});

test("resolveActionHelper: other conditions on the actor are left where they are", () => {
    const monk = actor({ effects: [
        { slug: "inner-upheaval", value: 1, duration: { type: "currentTurn" } },
        { slug: "rage", value: 2, duration: { type: "manual" } },
    ]});
    const out = resolve("avg", monk, [target()], strike({ consumesConditions: ["inner-upheaval"] }));
    assert.deepEqual(out.updatedActiveActor.effects.map(e => e.slug), ["rage"]);
});

//--- Once-per-turn riders spent by the Strike that lands ---

//A Strike carrying a rider tagged with the id it retires, as injectStrikeAugments would leave it
const strikeWithRider = () => strike({
    outcomes: {
        criticalSuccess: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 2, _classRider: true, _spends: "precisionEdge" }] },
        success: { text: "", effects: [{ type: "damage", damageType: "slashing", number: { numRolled: 1, diceRolled: 8, modifier: 0 }, multiplier: 1, _classRider: true, _spends: "precisionEdge" }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
});

test("resolveActionHelper: a landed Strike retires the once-per-turn rider it used", () => {
    //+14 against AC 22 hits more often than it misses, so the most likely outcome is a hit
    const result = resolve("avg", actor(), [target()], strikeWithRider());
    assert.deepEqual(result.updatedActiveActor.spentRiders, ["precisionEdge"]);
});

test("resolveActionHelper: a Strike that most likely misses keeps the rider for the next one", () => {
    const tough = target({ stats: { ...target().stats, attributes: { ...target().stats.attributes, ac: 40 } } });
    const result = resolve("avg", actor(), [tough], strikeWithRider());
    assert.equal(result.updatedActiveActor.spentRiders, undefined);
});

test("resolveActionHelper: choose mode leaves the spend to the commit, which knows the outcome", () => {
    const result = resolve("choose", actor(), [target()], strikeWithRider());
    assert.equal(result.updatedActiveActor.spentRiders, undefined);
});

//--- Damage reaching HP ---

test("resolveActionHelper: takes the expected damage off the target's health", () => {
    const result = resolve("avg", actor(), [target()], strike());
    assert.equal(hpOf(result), 54, "1d8+4 averages 8, times the 0.8 expected multiplier");
});

test("resolveActionHelper: subtracts resistance before the damage lands", () => {
    /*
        Resistance comes off the blow, not off the average of the blows that might have landed: the
        hit takes 8.5 - 3 half the time and the critical 17 - 3 in 15 of 100, which is 4.85 expected.
        Taking it off the probability-weighted 6.8 instead charged the full 3 against a Strike that
        misses 35% of the time, and read 3.
    */
    const resistant = target({ resistances: [{ damageType: "slashing", value: 3 }] });
    assert.equal(hpOf(resolve("avg", actor(), [resistant], strike())), 56);
});

test("resolveActionHelper: adds weakness before the damage lands", () => {
    //And the same the other way: a miss triggers no weakness, so it is worth 5 only on the 65% that hit
    const weak = target({ weaknesses: [{ damageType: "slashing", value: 5 }] });
    assert.equal(hpOf(resolve("avg", actor(), [weak], strike())), 50);
});

test("resolveActionHelper: a deadly critical is resisted once, not once per die", () => {
    /*
        The critical is 2*(1d8+4) plus an undoubled 1d10, which is one blow of one damage type. Its
        share of the expected damage is 0.15 * (17 + 5.5 - 5); resisting each die separately would
        take the 5 off twice and read 0.15 lower per point of resistance.
    */
    const deadly = strike({ traits: [{ name: "attack" }, { name: "deadly", data: { die: "d10" } }] });
    const resistant = target({ resistances: [{ damageType: "slashing", value: 5 }] });
    //hit: 0.5*(8.5-5) = 1.75, crit: 0.15*(22.5-5) = 2.625, so 4.375 expected and 4 off health
    assert.equal(hpOf(resolve("avg", actor(), [resistant], deadly)), 56);
});

test("resolveActionHelper: an immune target takes nothing at all", () => {
    const immune = target({ immunities: ["slashing"] });
    assert.equal(hpOf(resolve("avg", actor(), [immune], strike())), 60);
});

test("resolveActionHelper: temporary HP is spent before real HP", () => {
    const shielded = target();
    shielded.stats.tempHP = 4;
    const result = resolve("avg", actor(), [shielded], strike());
    const after = result.updatedTargetCharacters[0].stats;
    assert.equal(after.tempHP, 0, "the pool absorbs what it can");
    assert.equal(after.currentHealth, 58, "only the remaining 2 reaches health");
});

test("resolveActionHelper: temporary HP larger than the hit keeps health untouched", () => {
    const shielded = target();
    shielded.stats.tempHP = 20;
    const after = resolve("avg", actor(), [shielded], strike()).updatedTargetCharacters[0].stats;
    assert.equal(after.tempHP, 14);
    assert.equal(after.currentHealth, 60);
});

test("resolveActionHelper: health floors at zero rather than going negative", () => {
    const dying = target();
    dying.stats.currentHealth = 2;
    assert.equal(hpOf(resolve("avg", actor(), [dying], strike())), 0);
});

test("resolveActionHelper: reports the uncapped damage separately from the health lost", () => {
    //The theoretical figures the recap needs when health is floored or ignored
    const dying = target();
    dying.stats.currentHealth = 2;
    const result = resolve("avg", actor(), [dying], strike());
    assert.equal(result.rawDamageByTarget.t1, 6, "the full 6, not the 2 that fitted");
    assert.equal(hpOf(result), 0);
});

test("resolveActionHelper: leaves the characters it was given untouched", () => {
    const original = target();
    resolve("avg", actor(), [original], strike());
    assert.equal(original.stats.currentHealth, 60);
    assert.deepEqual(original.effects, []);
});

//--- Healing ---

test("resolveActionHelper: healing restores health but never past the maximum", () => {
    const heal = strike({
        name: "Heal",
        category: "spell",
        traits: [],
        check: { actorStat: "dc", targetStat: "will", reverseOutcome: true },
        outcomes: {
            criticalSuccess: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
            success: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
            failure: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
            criticalFailure: { text: "", effects: [{ type: "healing", number: { numRolled: 2, diceRolled: 8, modifier: 0 } }] },
        },
    });
    const hurt = target();
    hurt.stats.currentHealth = 10;
    assert.ok(hpOf(resolve("avg", actor(), [hurt], heal)) > 10);

    const nearlyFull = target();
    nearlyFull.stats.currentHealth = 59;
    assert.equal(hpOf(resolve("avg", actor(), [nearlyFull], heal)), 60, "no overheal past the maximum");
});

//--- Conditions and their provenance ---

test("resolveActionHelper: applies the condition of the outcome it resolved", () => {
    //Athletics +12 against Reflex DC 19 makes success the most likely outcome, which trips the target
    const result = resolve("avg", actor(), [target()], "Trip");
    const prone = result.updatedTargetCharacters[0].effects.find(e => e.slug === "prone");
    assert.ok(prone, "the target should be prone");
    assert.equal(prone.value, 1);
});

test("resolveActionHelper: stamps who applied a condition, in which round, with which action", () => {
    const result = resolve("avg", actor(), [target()], "Trip", { round: 3, actionName: "Trip" });
    const { source } = result.updatedTargetCharacters[0].effects.find(e => e.slug === "prone");
    assert.deepEqual(source.appliedBy, { id: "a1", name: "Valeros", side: "hero" });
    assert.equal(source.appliedRound, 3);
    assert.equal(source.appliedByAction, "Trip");
    assert.ok(source.instanceId, "and a stable id to attribute damage against");
});

test("resolveActionHelper: a condition aimed at the actor lands on the actor", () => {
    const proneActor = actor({ effects: [{ slug: "prone", value: 1, duration: { type: "manual" } }] });
    const result = resolve("avg", proneActor, [], "Stand");
    assert.ok(!result.updatedActiveActor.effects.some(e => e.slug === "prone"), "Stand clears prone");
});

test("resolveActionHelper: a target immune to the condition's trait does not gain it", () => {
    const fearless = target({ immunities: ["fear"] });
    const scare = strike({
        name: "Fear",
        category: "spell",
        traits: [],
        check: { actorStat: "dc", targetStat: "will", reverseOutcome: true },
        outcomes: {
            criticalSuccess: { text: "", effects: [] },
            success: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 1 }] },
            failure: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 2 }] },
            criticalFailure: { text: "", effects: [{ type: "addCondition", condition: "frightened", adjustBy: 3 }] },
        },
    });
    const result = resolve("avg", actor(), [fearless], scare);
    assert.ok(!result.updatedTargetCharacters[0].effects.some(e => e.slug === "frightened"));
});

//--- Persistent damage ---

const persistentStrike = () => strike({
    name: "Acid Splash",
    category: "spell",
    outcomes: {
        criticalSuccess: { text: "", effects: [] },
        success: { text: "", effects: [{ type: "damage", category: "persistent", damageType: "fire", number: { numRolled: 1, diceRolled: 6, modifier: 0 }, recoveryDC: 15 }] },
        failure: { text: "", effects: [] },
        criticalFailure: { text: "", effects: [] },
    },
});

test("resolveActionHelper: persistent damage becomes a condition and costs no health now", () => {
    const result = resolve("avg", actor(), [target()], persistentStrike());
    assert.equal(hpOf(result), 60, "it lands at the end of the round, not on application");
    const persistent = result.updatedTargetCharacters[0].effects.find(e => e.slug === "persistent fire");
    assert.ok(persistent);
    assert.equal(persistent.value, 3, "1d6 averages 3");
    assert.equal(persistent.damageType, "fire");
    assert.deepEqual(persistent.duration, { type: "flatCheck", dc: 15 });
});

test("resolveActionHelper: persistent damage of one type does not stack, the larger stays", () => {
    const burning = target({ effects: [{ slug: "persistent fire", value: 8, damageType: "fire", duration: { type: "flatCheck", dc: 15 } }] });
    const result = resolve("avg", actor(), [burning], persistentStrike());
    const persistent = result.updatedTargetCharacters[0].effects.filter(e => e.slug === "persistent fire");
    assert.equal(persistent.length, 1, "one entry, not two");
    assert.equal(persistent[0].value, 8, "the existing 8 beats the new 3");
});

test("resolveActionHelper: a target immune to the damage type takes no persistent condition", () => {
    const immune = target({ immunities: ["fire"] });
    const result = resolve("avg", actor(), [immune], persistentStrike());
    assert.ok(!result.updatedTargetCharacters[0].effects.some(e => e.slug === "persistent fire"));
});

test("resolveActionHelper: persistent damage carries the provenance of the action that caused it", () => {
    const result = resolve("avg", actor(), [target()], persistentStrike(), { round: 2, actionName: "Flaming Strike" });
    const { source } = result.updatedTargetCharacters[0].effects.find(e => e.slug === "persistent fire");
    assert.equal(source.appliedBy.name, "Valeros");
    assert.equal(source.appliedRound, 2);
});

//--- The multiple attack penalty carries back to the actor ---

test("resolveActionHelper: an attack advances the actor's attack counter", () => {
    assert.equal(resolve("avg", actor(), [target()], strike()).updatedActiveActor.mapAttacks, 1);
    assert.equal(resolve("avg", actor({ mapAttacks: 1 }), [target()], strike()).updatedActiveActor.mapAttacks, 2);
    assert.equal(resolve("avg", actor({ mapAttacks: 2 }), [target()], strike()).updatedActiveActor.mapAttacks, 2);
});

test("resolveActionHelper: a second attack lands for less, because it is rolled at -5", () => {
    const firstHp = hpOf(resolve("avg", actor(), [target()], strike()));
    const secondHp = hpOf(resolve("avg", actor({ mapAttacks: 1 }), [target()], strike()));
    assert.ok(secondHp > firstHp, "the penalised attack should do less damage");
});

//--- Conditions in play change the result ---

test("resolveActionHelper: a frightened target takes more from the same attack", () => {
    const scared = target({ effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" } }] });
    assert.ok(hpOf(resolve("avg", actor(), [scared], strike())) < hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: a frightened actor lands less with the same attack", () => {
    const scared = actor({ effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" } }] });
    assert.ok(hpOf(resolve("avg", scared, [target()], strike())) > hpOf(resolve("avg", actor(), [target()], strike())));
});

test("resolveActionHelper: the condition in play is attributed in the returned stats", () => {
    const scared = target({
        effects: [{ slug: "frightened", value: 2, duration: { type: "decrement" }, source: { instanceId: "f-1", appliedBy: { id: "a1", name: "Valeros", side: "hero" }, appliedRound: 1, appliedByAction: "Fear" } }],
    });
    const result = resolve("avg", actor(), [scared], strike());
    const [row] = result.actionStats.t1.perConditionImpacts;
    assert.equal(row.conditionName, "frightened");
    assert.equal(row.instanceId, "f-1");
    assert.ok(row.damageGain > 0);
});

//--- What comes back to the frontend ---

test("resolveActionHelper: returns a log and per-target stats by default", () => {
    const result = resolve("avg", actor(), [target()], strike());
    assert.ok(result.log, "the combat log");
    assert.ok(result.actionStats.t1, "and the stats keyed by target");
    assert.equal(result.pendingOutcomes, null, "nothing to pick in avg mode");
});

test("resolveActionHelper: lite mode skips the log and stats but still resolves the fight", () => {
    const result = resolve("avg", actor(), [target()], strike(), { lite: true });
    assert.equal(result.log, null);
    assert.equal(result.actionStats, null);
    assert.equal(hpOf(result), 54, "the health change still happened");
});

test("resolveActionHelper: choose mode changes nothing until an outcome is picked", () => {
    const result = resolve("choose", actor(), [target()], strike());
    assert.equal(hpOf(result), 60);
    assert.equal(result.pendingOutcomes.length, 1);
    assert.equal(result.pendingOutcomes[0].id, "t1");
    assert.equal(result.pendingOutcomes[0].side, "foe");
});

test("resolveActionHelper: the offered outcomes already account for the target's defences", () => {
    const resistant = target({ resistances: [{ damageType: "slashing", value: 3 }] });
    const result = resolve("choose", actor(), [resistant], strike());
    const { resolvedOutcomes } = result.pendingOutcomes[0];
    const damageOf = key => resolvedOutcomes[key].find(e => e.type === "damage").resolvedValue;
    /*
        1d8+4 averages 8.5. A hit floors that to 8 and then loses 3 to resistance; a critical
        doubles before flooring (17) and loses the 3 once, not twice.
    */
    assert.equal(damageOf("success"), 5);
    assert.equal(damageOf("criticalSuccess"), 14);
});

test("resolveActionHelper: luck mode lands somewhere the outcome table allows", () => {
    //Every possible result of this Strike, from a miss to a doubled 1d8+4
    for (let i = 0; i < 200; i++) {
        const hp = hpOf(resolve("luck", actor(), [target()], strike()));
        assert.ok(hp === 60 || (hp >= 60 - 24 && hp <= 60 - 5), `unexpected health ${hp}`);
    }
});

test("resolveActionHelper: several targets are each resolved against their own defences", () => {
    const resistant = target({ id: "t2", sourceID: "src-t2", name: "Kobold", resistances: [{ damageType: "slashing", value: 4 }] });
    const result = resolve("avg", actor(), [target(), resistant], strike());
    assert.equal(result.updatedTargetCharacters[0].stats.currentHealth, 54);
    //Resistance 4 off each degree it lands on: 0.5*(8.5-4) + 0.15*(17-4) is 4.2 expected
    assert.equal(result.updatedTargetCharacters[1].stats.currentHealth, 56);
    assert.equal(result.rawDamageByTarget.t1, 6);
    assert.equal(result.rawDamageByTarget.t2, 4);
});
