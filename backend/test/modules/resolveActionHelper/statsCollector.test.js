import { test } from "node:test";
import assert from "node:assert/strict";
import { collectStats } from "../../../modules/resolveActionHelper/statsCollector.js";
import likelihoodTable from "../../../utility/likelihoodTable.js";
import { MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE } from "../../../data/outcomeDefs.js";

/*
    The attribution layer: given a resolved action, how much of what happened is owed to the
    conditions in play. It answers by re-running the roll with the condition's contribution taken
    back out and reading the difference, so the tests below always state both the actual figure and
    the counterfactual it is measured against.

    Fixtures use a 6d6 damage effect (average 21) and an attack at +14, so the arithmetic in each
    assertion can be followed by hand.
*/

const DAMAGE_6D6 = { type: "damage", damageType: "fire", number: { numRolled: 6, diceRolled: 6, modifier: 0 } };

const chanceFor = (dc, mod, isSave = false) =>
    likelihoodTable(dc, mod, isSave ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE).chanceOfOutcome;

//A resolved roll against a target, as formatAction and resolveActionHelper leave it
const rollEntry = (overrides = {}) => {
    const base = {
        id: "t1",
        name: "Goblin",
        actionType: "roll",
        actionName: "Fireball",
        activeActorName: "Ezren",
        reverseOutcome: false,
        targetDC: { name: "ac", value: 22, breakdown: [] },
        rollModifier: { name: "strHit", value: 14, breakdown: [] },
        effects: [DAMAGE_6D6],
    };
    const entry = { ...base, ...overrides };
    /*
        An attack deals its damage on the two degrees it lands on; a save deals it on all four, at the
        tier multiplier. The counterfactuals read the 1x degree off this table - success for an attack,
        failure for a save - so a save entry built with an attack's table has no dice to price.
    */
    if (!entry.outcomeEffects) {
        entry.outcomeEffects = entry.reverseOutcome
            ? {
                criticalSuccess: { effects: [DAMAGE_6D6] },
                success: { effects: [DAMAGE_6D6] },
                failure: { effects: [DAMAGE_6D6] },
                criticalFailure: { effects: [DAMAGE_6D6] },
            }
            : {
                criticalSuccess: { effects: [DAMAGE_6D6] },
                success: { effects: [DAMAGE_6D6] },
                failure: { effects: [] },
                criticalFailure: { effects: [] },
            };
    }
    //Default the odds to whatever the entry's own DC and modifier imply
    if (!entry.chanceOfOutcome) {
        entry.chanceOfOutcome = chanceFor(entry.targetDC.value, entry.rollModifier.value, entry.reverseOutcome);
    }
    return entry;
};

const conditionSource = (overrides = {}) => ({
    instanceId: "frightened-abc",
    appliedBy: { id: "a1", name: "Ezren", side: "hero" },
    appliedRound: 2,
    appliedByAction: "Fear",
    ...overrides,
});

const targetChar = (effects = [], overrides = {}) => ({
    id: "t1",
    name: "Goblin",
    side: "foe",
    effects,
    resistances: [],
    weaknesses: [],
    immunities: [],
    stats: { currentHealth: 60, maxHealth: 60 },
    ...overrides,
});

const actorChar = (effects = []) => ({ id: "a1", name: "Ezren", side: "hero", effects });

//A frightened 2 sitting on the target, with the AC penalty it caused already folded into the DC
const frightenedOnTarget = () => ({
    entry: rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
    }),
    chars: [targetChar([{ slug: "frightened", value: 2, duration: { type: "decrement" }, source: conditionSource() }])],
});

//--- conditionImpacts: the round-level "these conditions shifted the roll" summary ---

test("collectStats: no conditions in the breakdown means nothing to attribute", () => {
    const stats = collectStats([rollEntry()], "avg", [targetChar()], actorChar());
    assert.deepEqual(stats.t1.conditionImpacts, []);
    assert.deepEqual(stats.t1.perConditionImpacts, []);
});

test("collectStats: a condition on the target is measured against the roll without it", () => {
    const { entry, chars } = frightenedOnTarget();
    const [impact] = collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts;
    /*
        AC 22 becomes 20, so against +14 the expected multiplier rises from 0.8 to 1.0. Applied to
        6d6 (average 21) that is floor(21 * 0.2) = 4 extra damage, and the hit rate goes from 65% to
        75%, a factor of 1.15.
    */
    assert.equal(impact.damageGain, 4);
    assert.equal(impact.hitMultiplier, 1.15);
    assert.deepEqual(impact.targetConditions, ["frightened 2"], "the level is part of the name");
    assert.deepEqual(impact.actorConditions, []);
    assert.equal(impact.targetName, "Goblin");
    assert.equal(impact.actorName, "Ezren");
});

test("collectStats: a level 1 condition is named without a number", () => {
    const entry = rollEntry({
        targetDC: { name: "ac", value: 21, breakdown: [{ source: "clumsy", valueChange: -1, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "clumsy", value: 1, duration: { type: "decrement" }, source: conditionSource() }])];
    const [impact] = collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts;
    assert.deepEqual(impact.targetConditions, ["clumsy"]);
});

test("collectStats: a condition that shifts nothing produces no impact row", () => {
    //A breakdown entry that nets to zero leaves the odds untouched, so there is nothing to report
    const entry = rollEntry({
        targetDC: { name: "ac", value: 22, breakdown: [{ source: "frightened", valueChange: 0, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "frightened", value: 0, source: conditionSource() }])];
    assert.deepEqual(collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts, []);
});

test("collectStats: a bonus on the actor is credited as raising the odds", () => {
    //inspired-courage adds to the roll rather than subtracting from the DC
    const entry = rollEntry({
        rollModifier: { name: "strHit", value: 15, breakdown: [{ source: "inspired-courage", valueChange: 1, type: "status" }] },
    });
    const chars = [targetChar()];
    const actor = actorChar([{ slug: "inspired-courage", value: 1, source: conditionSource({ instanceId: "ic-1" }) }]);
    const [impact] = collectStats([entry], "avg", chars, actor).t1.conditionImpacts;
    assert.deepEqual(impact.actorConditions, ["inspired-courage"]);
    assert.equal(impact.actorArrow, "↑", "a bonus to the roller points up");
    assert.ok(impact.damageGain > 0);
});

//--- perConditionImpacts: one row per applied condition, carrying who applied it ---

test("collectStats: each condition is isolated and stamped with its provenance", () => {
    const { entry, chars } = frightenedOnTarget();
    const [row] = collectStats([entry], "avg", chars, actorChar()).t1.perConditionImpacts;
    assert.equal(row.conditionName, "frightened");
    assert.equal(row.instanceId, "frightened-abc");
    assert.deepEqual(row.appliedBy, { id: "a1", name: "Ezren", side: "hero" });
    assert.equal(row.appliedRound, 2);
    assert.equal(row.appliedByAction, "Fear");
    assert.equal(row.onName, "Goblin", "which combatant was carrying the condition");
    /*
        Measured as the damage with the condition less the damage without it (21 - 16 = 5), where
        the round-level figure above scales the dice by the difference in multiplier
        (floor(21 * 0.2) = 4). The two round differently on purpose: this one is resistance-aware
        and so has to compute each side in full.
    */
    assert.equal(row.damageGain, 5);
});

test("collectStats: two conditions on one roll are attributed separately", () => {
    const entry = rollEntry({
        targetDC: {
            name: "ac",
            value: 19,
            breakdown: [
                { source: "frightened", valueChange: -2, type: "status" },
                { source: "off-guard", valueChange: -1, type: "circumstance" },
            ],
        },
    });
    const chars = [targetChar([
        { slug: "frightened", value: 2, source: conditionSource() },
        { slug: "off-guard", value: 1, source: conditionSource({ instanceId: "og-1", appliedByAction: "Trip" }) },
    ])];
    const rows = collectStats([entry], "avg", chars, actorChar()).t1.perConditionImpacts;
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(r => r.conditionName).sort(), ["frightened", "off-guard"]);
    //Each is measured on its own, so neither absorbs the other's share
    rows.forEach(r => assert.ok(r.damageGain > 0, `${r.conditionName} was credited nothing`));
    assert.deepEqual(rows.map(r => r.instanceId).sort(), ["frightened-abc", "og-1"]);
});

test("collectStats: the same condition on both sides of a roll stays two separate applications", () => {
    //The actor and the target are both frightened; one helps the roll, the other hinders it
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        rollModifier: { name: "strHit", value: 13, breakdown: [{ source: "frightened", valueChange: -1, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource({ instanceId: "on-target" }) }])];
    const actor = actorChar([{ slug: "frightened", value: 1, source: conditionSource({ instanceId: "on-actor" }) }]);
    const rows = collectStats([entry], "avg", chars, actor).t1.perConditionImpacts;
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(r => r.instanceId).sort(), ["on-actor", "on-target"]);
    //The one on the actor cost damage, the one on the target added it
    assert.ok(rows.find(r => r.instanceId === "on-target").damageGain > 0);
    assert.ok(rows.find(r => r.instanceId === "on-actor").damageGain < 0);
});

test("collectStats: a condition applied by hand still gets a row, with no applier recorded", () => {
    const { entry } = frightenedOnTarget();
    const chars = [targetChar([{ slug: "frightened", value: 2, source: { instanceId: "manual-1", appliedBy: null, appliedRound: null, appliedByAction: null } }])];
    const [row] = collectStats([entry], "avg", chars, actorChar()).t1.perConditionImpacts;
    assert.equal(row.instanceId, "manual-1");
    assert.equal(row.appliedBy, null);
    assert.ok(row.damageGain > 0);
});

test("collectStats: a condition on a target immune to the damage is credited nothing", () => {
    //Shifting the odds is worth nothing when every point of the damage is zeroed anyway
    const { entry } = frightenedOnTarget();
    const immune = targetChar(
        [{ slug: "frightened", value: 2, source: conditionSource() }],
        { immunities: ["fire"] },
    );
    assert.deepEqual(collectStats([entry], "avg", [immune], actorChar()).t1.perConditionImpacts, []);
});

test("collectStats: resistance is applied to both sides of the counterfactual", () => {
    const { entry } = frightenedOnTarget();
    const resistant = targetChar(
        [{ slug: "frightened", value: 2, source: conditionSource() }],
        { resistances: [{ damageType: "fire", value: 5 }] },
    );
    const [row] = collectStats([entry], "avg", [resistant], actorChar()).t1.perConditionImpacts;
    //21 less 5 resistance against 16 less 5 resistance, so the gain survives at 5
    assert.equal(row.damageGain, 5);
});

//--- Luck mode: the counterfactual is the same die roll against the baseline number ---

test("collectStats: a condition that turns a miss into a hit is credited the whole hit", () => {
    /*
        Face 6 against +14 totals 20. That meets the debuffed AC of 20 but not the true AC of 22,
        so without frightened this roll was a miss and every point of the damage is owed to it.
    */
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        diceResult: 6,
        outcomeKey: "success",
        resolvedDamage: 24,
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const stats = collectStats([entry], "luck", chars, actorChar()).t1;
    assert.equal(stats.conditionImpacts[0].from, "failure");
    assert.equal(stats.conditionImpacts[0].to, "success");
    assert.equal(stats.conditionImpacts[0].damageGain, 24);
    assert.equal(stats.perConditionImpacts[0].damageGain, 24);
});

test("collectStats: a condition that turns a hit into a critical is credited half the damage", () => {
    //Face 16 totals 30: ten over the debuffed AC of 20, but only eight over the true AC of 22
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        diceResult: 16,
        outcomeKey: "criticalSuccess",
        resolvedDamage: 24,
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const [impact] = collectStats([entry], "luck", chars, actorChar()).t1.conditionImpacts;
    assert.equal(impact.from, "success");
    assert.equal(impact.to, "criticalSuccess");
    assert.equal(impact.damageGain, 12, "the doubling is what the condition bought, not the whole 24");
});

test("collectStats: a condition that did not change this particular roll is credited nothing", () => {
    //Face 18 totals 32, comfortably over either AC, so the debuff made no difference here
    const entry = rollEntry({
        targetDC: { name: "ac", value: 20, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
        diceResult: 18,
        outcomeKey: "criticalSuccess",
        resolvedDamage: 24,
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const stats = collectStats([entry], "luck", chars, actorChar()).t1;
    assert.deepEqual(stats.conditionImpacts, []);
    assert.deepEqual(stats.perConditionImpacts, []);
});

//--- Saves read from the target's point of view ---

test("collectStats: on a save the roller is the target, so a lower save is worth damage", () => {
    /*
        The target rolls Reflex against the caster's DC. Frightened on the target lowers that roll,
        which raises the damage, and the save multiplier table (critical failure = double) is the
        one that has to be used to price it.
    */
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 7, breakdown: [{ source: "frightened", valueChange: -2, type: "status" }] },
    });
    const chars = [targetChar([{ slug: "frightened", value: 2, source: conditionSource() }])];
    const [impact] = collectStats([entry], "avg", chars, actorChar()).t1.conditionImpacts;
    assert.ok(impact.damageGain > 0, "a worse save means more damage, not less");
    assert.deepEqual(impact.targetConditions, ["frightened 2"]);
    //The hit rate for a save is the target failing it
    assert.ok(impact.hitMultiplier > 1);
});

//--- Counterfactuals: the debuffs this roll did not face ---

//One hypothesis out of a target's counterfactual list, undefined when it was not worth reporting
const cf = (stats, key) => stats.counterfactualImpacts.find(i => i.key === key);

test("collectStats: off-guard is costed against every attack that is not already facing it", () => {
    const stats = collectStats([rollEntry()], "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rollOutcome.offGuardBenefit, 2);
    const impact = cf(stats, "offGuard");
    //AC 22 down to 20 is the same two points frightened was worth above
    assert.equal(impact.damageGain, 5);
    assert.equal(impact.hitMultiplier, 1.15);
});

test("collectStats: a target already off-guard has no hypothetical left to offer", () => {
    const alreadyOffGuard = targetChar([{ slug: "off-guard", value: 1, source: conditionSource({ instanceId: "og" }) }]);
    const stats = collectStats([rollEntry()], "avg", [alreadyOffGuard], actorChar()).t1;
    assert.equal(cf(stats, "offGuard"), undefined);
    assert.equal(stats.rollOutcome.offGuardBenefit, 0);
});

test("collectStats: a prone target counts as already off-guard", () => {
    //prone grants off-guard, so costing it again would double-count the same two points
    const proneTarget = targetChar([{ slug: "prone", value: 1, source: conditionSource({ instanceId: "p" }) }]);
    const stats = collectStats([rollEntry()], "avg", [proneTarget], actorChar()).t1;
    assert.equal(cf(stats, "offGuard"), undefined);
});

test("collectStats: an existing circumstance penalty is netted off the off-guard benefit", () => {
    //Circumstance penalties do not stack, so only the part above the existing one is new
    const entry = rollEntry({
        targetDC: { name: "ac", value: 21, breakdown: [{ source: "cover shift", valueChange: -1, type: "circumstance" }] },
    });
    const stats = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rollOutcome.offGuardBenefit, 1);
});

test("collectStats: a save is never costed for off-guard, which only touches AC", () => {
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 9, breakdown: [] },
    });
    const stats = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(cf(stats, "offGuard"), undefined);
    assert.equal(stats.rollOutcome.offGuardBenefit, 0);
});

test("collectStats: in luck mode off-guard is only reported when it would have changed the roll", () => {
    const chars = [targetChar()];
    //Face 18 totals 32, over AC 22 either way
    const noChange = rollEntry({ diceResult: 18, outcomeKey: "criticalSuccess", resolvedDamage: 24 });
    assert.equal(cf(collectStats([noChange], "luck", chars, actorChar()).t1, "offGuard"), undefined);

    //Face 7 totals 21: short of AC 22, but enough against the off-guard AC of 20
    const wouldChange = rollEntry({ diceResult: 7, outcomeKey: "failure" });
    const impact = cf(collectStats([wouldChange], "luck", chars, actorChar()).t1, "offGuard");
    assert.equal(impact.from, "failure");
    assert.equal(impact.to, "success");
    assert.ok(impact.damageGain > 0, "the hit it would have been is rolled out");
});

test("collectStats: a save is costed for the debuffs that would have worsened it", () => {
    //frightened penalises checks, so on a save it comes off the target's roll rather than its AC
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 9, breakdown: [] },
    });
    const stats = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.ok(cf(stats, "frightened1").damageGain > 0, "a worse save is more damage, not less");
    assert.ok(cf(stats, "frightened3").damageGain > cf(stats, "frightened1").damageGain);
});

test("collectStats: a hypothesis the target is halfway to is only costed for the rest of it", () => {
    //frightened 2 is already folded into the AC, so frightened 1 has nothing left to add and
    //frightened 3 is worth the one point above it, not three
    const { entry, chars } = frightenedOnTarget();
    const stats = collectStats([entry], "avg", chars, actorChar()).t1;
    assert.equal(cf(stats, "frightened1"), undefined);
    assert.ok(cf(stats, "frightened3").damageGain > 0);
    assert.ok(cf(stats, "frightened3").damageGain < cf(stats, "offGuard").damageGain, "one point is worth less than two");
});

test("collectStats: a save one degree better is costed as damage removed, in luck mode only", () => {
    const entry = rollEntry({
        reverseOutcome: true,
        targetDC: { name: "dc", value: 24, breakdown: [] },
        rollModifier: { name: "reflex", value: 9, breakdown: [] },
        diceResult: 8, outcomeKey: "failure", resolvedDamage: 21,
    });
    const chars = [targetChar()];
    const impact = cf(collectStats([entry], "luck", chars, actorChar()).t1, "targetSavedBetter");
    assert.equal(impact.to, "success");
    //A basic save success halves what landed, so the hypothesis removes damage rather than adding it
    assert.equal(impact.damageGain, -10);
    //An averaged action has no single outcome to move, so nothing is claimed for it
    assert.equal(cf(collectStats([entry], "avg", chars, actorChar()).t1, "targetSavedBetter"), undefined);
});

//--- Damage that never reached HP ---

test("collectStats: reports what resistance, immunity and temporary HP each kept off", () => {
    const entry = rollEntry({
        effects: [{
            ...DAMAGE_6D6,
            _rawDamage: 16,
            _tempHPAbsorbed: 3,
            _damageModifiers: [{ kind: "resistance", value: 5, delta: -5 }],
        }],
    });
    const { damagePrevented } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.deepEqual(damagePrevented, { resistance: 5, immunity: 0, tempHP: 3, weakness: 0 });
});

test("collectStats: immunity is counted apart from resistance", () => {
    //Immunity zeroes an instance rather than trimming it, so the two are not the same measurement
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _damageModifiers: [{ kind: "immunity", delta: -21 }] }],
    });
    const { damagePrevented } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(damagePrevented.immunity, 21);
    assert.equal(damagePrevented.resistance, 0);
});

test("collectStats: a weakness is recorded as damage added, not damage prevented", () => {
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _damageModifiers: [{ kind: "weakness", value: 5, delta: 5 }] }],
    });
    const { damagePrevented } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(damagePrevented.weakness, 5);
    assert.equal(damagePrevented.resistance, 0);
});

test("collectStats: prevention accumulates when one target appears in several entries", () => {
    const withResistance = amount => rollEntry({
        effects: [{ ...DAMAGE_6D6, _damageModifiers: [{ kind: "resistance", value: amount, delta: -amount }] }],
    });
    const { damagePrevented } = collectStats([withResistance(5), withResistance(4)], "avg", [targetChar()], actorChar()).t1;
    assert.equal(damagePrevented.resistance, 9);
});

//--- Raw totals and self-buff attribution ---

test("collectStats: raw damage and healing total across every entry, roll or not", () => {
    const entries = [
        rollEntry({ rawDamage: 12 }),
        { id: "t1", name: "Goblin", actionType: "automatic", effects: [], rawDamage: 3, rawHealing: 8 },
    ];
    const stats = collectStats(entries, "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rawDamage, 15);
    assert.equal(stats.rawHealing, 8);
});

test("collectStats: an automatic action gets no roll outcome but is still counted", () => {
    const entries = [{ id: "t1", name: "Goblin", actionType: "automatic", effects: [], rawDamage: 6 }];
    const stats = collectStats(entries, "avg", [targetChar()], actorChar()).t1;
    assert.equal(stats.rollOutcome, null);
    assert.equal(stats.rawDamage, 6);
});

test("collectStats: a self-buff rider is attributed to the feature that granted it", () => {
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _rawDamage: 4, _augment: { label: "Rage", source: "rage" } }],
    });
    const [augment] = collectStats([entry], "avg", [targetChar()], actorChar()).t1.actorAugmentImpacts;
    assert.deepEqual(augment, { label: "Rage", source: "rage", damage: 4 });
});

test("collectStats: a rider that dealt nothing is not listed", () => {
    const entry = rollEntry({
        effects: [{ ...DAMAGE_6D6, _rawDamage: 0, _augment: { label: "Rage", source: "rage" } }],
    });
    assert.deepEqual(collectStats([entry], "avg", [targetChar()], actorChar()).t1.actorAugmentImpacts, []);
});

//--- rollOutcome: what the recap prints about the roll itself ---

test("collectStats: reports the die faces each outcome tier starts at", () => {
    //AC 22 against +14 needs an 8, so a 7 fails and an 18 crits
    const { rollOutcome } = collectStats([rollEntry()], "avg", [targetChar()], actorChar()).t1;
    assert.deepEqual(rollOutcome.thresholds, { cf: -2, f: 7, s: 8, cs: 18 });
});

test("collectStats: reports the multiple attack penalty that was applied", () => {
    const entry = rollEntry({
        rollModifier: { name: "strHit", value: 9, breakdown: [{ source: "MAP", valueChange: -5 }] },
    });
    const { rollOutcome } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(rollOutcome.mapPenalty, 5);
});

test("collectStats: names the most likely outcome when no die was rolled", () => {
    const { rollOutcome } = collectStats([rollEntry()], "avg", [targetChar()], actorChar()).t1;
    assert.equal(rollOutcome.outcomeKey, undefined, "nothing was rolled");
    assert.equal(rollOutcome.avgOutcomeKey, "success", "50% success beats the other three");
});

test("collectStats: reports the rolled outcome instead once a die exists", () => {
    const entry = rollEntry({ diceResult: 18, outcomeKey: "criticalSuccess" });
    const { rollOutcome } = collectStats([entry], "luck", [targetChar()], actorChar()).t1;
    assert.equal(rollOutcome.outcomeKey, "criticalSuccess");
    assert.equal(rollOutcome.diceResult, 18);
    assert.equal(rollOutcome.avgOutcomeKey, undefined);
});

test("collectStats: keeps each target's figures apart", () => {
    const second = rollEntry({ id: "t2", name: "Kobold", rawDamage: 7 });
    const stats = collectStats([rollEntry({ rawDamage: 12 }), second], "avg", [targetChar(), targetChar([], { id: "t2", name: "Kobold" })], actorChar());
    assert.equal(stats.t1.rawDamage, 12);
    assert.equal(stats.t2.rawDamage, 7);
    assert.deepEqual(Object.keys(stats).sort(), ["t1", "t2"]);
});
