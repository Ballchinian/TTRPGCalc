import { effectModules } from "../effects/effectModules/effectModules.js";
import STAT_EXPANSIONS from "../effects/statExpansions.js";
import successTable from "../../utility/successTable.js";
import likelihoodTable from "../../utility/likelihoodTable.js";
import { sumOfDiceDetailed } from "../../utility/diceUtils.js";
import { OUTCOME_KEYS_INDEXED, MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE } from "../../data/outcomeDefs.js";
import { applyDamageModifiers } from "./actionResolution.js";
import {
    expectedMultiplier, damageGainBetweenMultipliers, getDamageEffects, successRateMultiplier,
} from "./outcomeMaths.js";

/*
    What each roll would have done under one more debuff than it actually faced.

    Every hypothesis is imagined onto the target, so a condition only produces a row when it touches
    the side of the roll the target owns: its AC on an attack, its saving throw on a spell. The
    penalty and the bonus type are read from the effect module rather than written here, which is
    what keeps a hypothetical and the real thing agreeing on what the condition is worth.

    Adding a hypothesis is an entry in COUNTERFACTUALS. Nothing below is special-cased to off-guard,
    which was the only case the engine modelled before this list existed.
*/

export const COUNTERFACTUALS = [
    {
        key: "offGuard",
        label: "if off-guard",
        detail: "Flanked, feinted, or hit by anything else granting off-guard: -2 circumstance to AC.",
        condition: { slug: "off-guard", value: 1 },
        //prone, grabbed and restrained all grant off-guard, so a target under one already has it
        grantedByFlag: "offGuard",
    },
    {
        key: "frightened1",
        label: "if frightened 1",
        detail: "One landed Demoralize: -1 status to the target's checks and DCs.",
        condition: { slug: "frightened", value: 1 },
    },
    {
        key: "frightened3",
        label: "if frightened 3",
        detail: "A fear spell on a critical failure, before it ticks back down.",
        condition: { slug: "frightened", value: 3 },
    },
    {
        key: "clumsy2",
        label: "if clumsy 2",
        detail: "-2 status to everything Dexterity governs: AC, Reflex saves, ranged attacks.",
        condition: { slug: "clumsy", value: 2 },
    },
    {
        key: "targetSavedBetter",
        label: "if the target had saved one step better",
        detail: "What the spell would have cost had the save landed one degree higher.",
        outcomeShift: 1,
        savesOnly: true,
        luckOnly: true,
    },
];

//Largest modifier of one bonus type and sign already folded into a roll's breakdown
function existingOfType(breakdown, bonusType, sign) {
    return (breakdown ?? [])
        .filter(b => b.type === bonusType && Math.sign(b.valueChange) === sign)
        .reduce((max, b) => Math.max(max, Math.abs(b.valueChange)), 0);
}

/*
    What imagining `slug` at `value` onto the target moves on this roll: a signed delta to the DC
    (attacks, where the target owns the AC) or to the roll modifier (saves, where the target rolls).

    Returns null when the condition does not touch the stat this roll uses, or when the target
    already carries an equal or larger modifier of the same bonus type. Those do not stack in PF2e,
    so only the part above what is already there is new, and costing a whole penalty against a
    target that is halfway there is the double count this replaced.
*/
export function conditionShift(slug, value, entry, isSave, dcBreakdown, modBreakdown) {
    const statMod = effectModules[slug]?.statModifier;
    if (!statMod) return null;

    const affected = new Set(statMod.affectedStats.flatMap(key => STAT_EXPANSIONS[key] ?? [key]));
    const stat = isSave ? entry.rollModifier?.name : entry.targetDC?.name;
    if (!stat || !affected.has(stat)) return null;

    const sign = statMod.operation === "subtract" ? -1 : 1;
    //fixedValue overrides the level for binary conditions (off-guard is always exactly 2)
    const size = statMod.fixedValue ?? value;
    const existing = existingOfType(isSave ? modBreakdown : dcBreakdown, statMod.bonusType, sign);
    const delta = sign * Math.max(0, size - existing);
    if (delta === 0) return null;

    return isSave ? { dcDelta: 0, modDelta: delta } : { dcDelta: delta, modDelta: 0 };
}

/*
    Hypothetical damage rolled out in full, for a roll that dealt nothing to scale from. Elemental
    traits store a null multiplier so the tier table governs, the same way resolveCheckedAction does:
    without that the dice would show at 1x on what was actually a failure.
*/
function rollOutcomeDamage(entry, outcomeKey, multTable, targetChar, rng = Math.random) {
    const tierMult = multTable[outcomeKey] ?? 0;
    const effects = (entry.outcomeEffects?.[outcomeKey]?.effects ?? []).filter(e => e.type === "damage");
    const parts = [];
    let damage = 0;

    for (const e of effects) {
        const mult = (entry.reverseOutcome || e.multiplier == null) ? tierMult : e.multiplier;
        if (mult === 0) continue;
        const { total, rolls, bonusRolls, modifier, multiplier } = sumOfDiceDetailed(e.number, mult, rng);
        const modifiedTotal = targetChar ? applyDamageModifiers(total, e.damageType, targetChar, e.category) : total;
        damage += modifiedTotal;
        const rollSum = rolls.reduce((s, r) => s + r, 0) + bonusRolls.reduce((s, r) => s + r, 0);
        let expr = `${e.number.numRolled}d${e.number.diceRolled} [${rolls.join(", ")}]`;
        if (bonusRolls.length > 0) expr += ` + [${bonusRolls.join(", ")}]`;
        if (modifier > 0) expr += ` + ${modifier}`;
        else if (modifier < 0) expr += ` ${modifier}`;
        if (multiplier !== 1) expr += ` = ${rollSum + modifier} *${multiplier} = ${modifiedTotal}`;
        else expr += ` = ${modifiedTotal}`;
        parts.push(expr);
    }

    return { damage, tooltip: parts.length > 0 ? parts.join(" | ") : null };
}

//One resolved roll re-read at a different outcome tier: what the change was worth in damage
function outcomeChangeImpact(entry, toOutcome, multTable, targetChar, rng) {
    const fromMult = multTable[entry.outcomeKey] ?? 0;
    const toMult = multTable[toOutcome] ?? 0;
    const base = { from: entry.outcomeKey, to: toOutcome };

    //The roll landed damage, so scale what was actually rolled rather than reaveraging the dice
    if (fromMult > 0 && entry.resolvedDamage !== undefined) {
        const damageGain = Math.round(entry.resolvedDamage * (toMult - fromMult) / fromMult);
        return {
            ...base,
            damageGain,
            damageGainTooltip: `${entry.resolvedDamage} actual dmg * (*${toMult} - *${fromMult}) / *${fromMult} = ${damageGain}`,
        };
    }

    const { damage, tooltip } = rollOutcomeDamage(entry, toOutcome, multTable, targetChar, rng);
    return { ...base, damageGain: damage, damageGainTooltip: tooltip };
}

//The same roll with the DC or modifier shifted, read against what actually happened
function evaluateShift(entry, isSave, diceMode, targetChar, { dcDelta = 0, modDelta = 0 }, rng) {
    const multTable = isSave ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;
    const dc = entry.targetDC.value + dcDelta;
    const mod = entry.rollModifier.value + modDelta;

    if (diceMode === "luck") {
        if (entry.diceResult === undefined || !entry.outcomeKey) return null;
        //Carries the incapacitation shift so the counterfactual differs only by the shift being asked about
        const outcome = successTable(dc, mod, entry.diceResult, undefined, entry.outcomeShift ?? 0);
        if (outcome === entry.outcomeKey) return null;
        return outcomeChangeImpact(entry, outcome, multTable, targetChar, rng);
    }

    if (diceMode === "avg" || diceMode === "choose") {
        const actualNorm = entry.chanceOfOutcome ?? {};
        const { chanceOfOutcome: shiftedNorm } = likelihoodTable(dc, mod, multTable, undefined, entry.outcomeShift ?? 0, entry.rollAdjust ?? null);
        const damageEffects = getDamageEffects(entry, diceMode);
        //Reported even when the gain rounds to 0: the shift is real and the hit rate still moved
        return {
            hitMultiplier: successRateMultiplier(shiftedNorm, actualNorm, isSave),
            damageGain: damageGainBetweenMultipliers(
                damageEffects,
                expectedMultiplier(shiftedNorm, multTable),
                expectedMultiplier(actualNorm, multTable),
                targetChar,
            ),
        };
    }

    return null;
}

/*
    The same roll with the target's degree of success moved `steps` in its own favour. Only a rolled
    save has an outcome to move: an attack is not something the target rolls, and an averaged action
    reports an expectation across every tier rather than landing on one.
*/
function evaluateOutcomeShift(entry, steps, targetChar, rng) {
    if (entry.diceResult === undefined || !entry.outcomeKey) return null;
    const index = OUTCOME_KEYS_INDEXED.indexOf(entry.outcomeKey);
    if (index === -1) return null;
    const shifted = Math.max(0, Math.min(OUTCOME_KEYS_INDEXED.length - 1, index + steps));
    if (shifted === index) return null;
    return outcomeChangeImpact(entry, OUTCOME_KEYS_INDEXED[shifted], BASIC_SAVE_MULTIPLIER_TABLE, targetChar, rng);
}

//True when the target is already under the condition, or under something that grants it
function alreadyCarries(targetChar, { slug, value }, grantedByFlag) {
    const effects = targetChar?.effects ?? [];
    if (effects.some(e => e.slug === slug && (e.value ?? 1) >= value)) return true;
    return !!grantedByFlag && effects.some(e => effectModules[e.slug]?.[grantedByFlag] === true);
}

/*
    Every hypothesis worth reporting for one roll, biggest gain first. A counterfactual that would
    not have changed anything is dropped rather than listed at zero: the point of the row is the
    debuff that was missing, and a wall of "no difference" hides the ones that were.
*/
export function analyzeCounterfactuals(entry, isSave, dcBreakdown, modBreakdown, diceMode, activeActorName, targetChar, rng = Math.random) {
    const base = { targetId: entry.id, targetName: entry.name, actorName: activeActorName };
    const impacts = [];

    for (const def of COUNTERFACTUALS) {
        if (def.savesOnly && !isSave) continue;
        if (def.luckOnly && diceMode !== "luck") continue;

        let impact = null;
        if (def.condition) {
            if (alreadyCarries(targetChar, def.condition, def.grantedByFlag)) continue;
            const shift = conditionShift(def.condition.slug, def.condition.value, entry, isSave, dcBreakdown, modBreakdown);
            if (!shift) continue;
            impact = evaluateShift(entry, isSave, diceMode, targetChar, shift, rng);
        } else if (def.outcomeShift) {
            impact = evaluateOutcomeShift(entry, def.outcomeShift, targetChar, rng);
        }

        if (impact) impacts.push({ ...base, key: def.key, label: def.label, detail: def.detail, ...impact });
    }

    return impacts.sort((a, b) => Math.abs(b.damageGain ?? 0) - Math.abs(a.damageGain ?? 0));
}

/*
    How much of a penalty the off-guard hypothetical still has to offer against this roll, which the
    recap shows beside the roll itself rather than as a counterfactual row. 0 once the target is
    already off-guard or already carrying an equal circumstance penalty to AC.
*/
export function offGuardBenefit(entry, isSave, dcBreakdown, modBreakdown, targetChar) {
    const def = COUNTERFACTUALS.find(c => c.key === "offGuard");
    if (isSave || alreadyCarries(targetChar, def.condition, def.grantedByFlag)) return 0;
    const shift = conditionShift(def.condition.slug, def.condition.value, entry, isSave, dcBreakdown, modBreakdown);
    return shift ? Math.abs(shift.dcDelta) : 0;
}
