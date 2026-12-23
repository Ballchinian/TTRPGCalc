import { effectModules } from "../effects/effectModules/effectModules.ts";
import successTable from "../../utility/successTable.ts";
import likelihoodTable from "../../utility/likelihoodTable.ts";
import { OUTCOME_KEYS, MULTIPLIER_TABLE, BASIC_SAVE_MULTIPLIER_TABLE, type Outcome } from "../../data/outcomeDefs.ts";
import { analyzeCounterfactuals, offGuardBenefit, type CounterfactualImpact } from "./counterfactuals.ts";
import {
    expectedMultiplier, computeDamageGain, damageGainBetweenMultipliers, getDamageEffects,
    rawDamageForOutcome, successRateMultiplier, probsShifted,
} from "./outcomeMaths.ts";
import type { ActionEffect, DamageModifier } from "../../types/action.ts";
import type { Combatant, StatChange } from "../../types/combatant.ts";
import type { Applier, AppliedCondition } from "../../types/condition.ts";
import type { ActionEntry, DiceMode, RollEntry } from "../../types/resolution.ts";

type Arrow = "↑" | "↓";

//What every condition on both sides did to one roll, taken together
interface ConditionImpact {
    targetId: string;
    targetName: string;
    actorName?: string;
    actorConditions: string[];
    targetConditions: string[];
    actorArrow: Arrow;
    targetArrow: Arrow;
    from?: Outcome;
    to?: Outcome;
    hitMultiplier?: number | null;
    damageGain: number;
}

//What one applied condition did on its own, and who gets the credit
interface PerConditionImpact {
    conditionName: string;
    damageGain: number;
    instanceId: string | null;
    appliedBy: Applier | null;
    appliedRound: number | null;
    appliedByAction: string | null;
    origin: string | null;
    onName: string | null;
}

interface DamagePrevented {
    resistance: number;
    immunity: number;
    tempHP: number;
    weakness: number;
}

interface DamageTypeModifiers {
    damageType: string;
    mods: DamageModifier[];
}

export interface TargetStats {
    conditionImpacts: ConditionImpact[];
    counterfactualImpacts: CounterfactualImpact[];
    perConditionImpacts: PerConditionImpact[];
    actorAugmentImpacts: { label: string; source: string; damage: number }[];
    rollOutcome: ReturnType<typeof buildRollOutcome> | null;
    rawDamage: number;
    rawHealing: number;
    diceTooltip: string | null;
    healingTooltip: string | null;
    damagePrevented: DamagePrevented;
    dmgModifierInfo?: DamageTypeModifiers[];
}

type MaybeCombatant = Combatant | null | undefined;

//PF2e: outcomes shift by 10 across critical thresholds (e.g. roll >= DC+10 = crit success)
const CRIT_THRESHOLD_SHIFT = 10;

const CONDITION_NAMES = new Set(Object.keys(effectModules));

//Sum what conditions contribute to a breakdown side (positive = boosted, negative = penalised)
function conditionContribution(breakdown: StatChange[]): number {
    return breakdown
        .filter(b => CONDITION_NAMES.has(b.source.toLowerCase()))
        .reduce((sum, b) => sum + b.valueChange, 0);
}

//Build condition source names with level included (e.g. "frightened 3")
function conditionSourcesWithLevel(breakdown: StatChange[], characterEffects: AppliedCondition[]): string[] {
    return [...new Set(
        breakdown
            .filter(b => CONDITION_NAMES.has(b.source.toLowerCase()))
            .map(b => {
                const eff = characterEffects.find(e => e.slug === b.source.toLowerCase());
                return eff && eff.value > 1 ? `${b.source} ${eff.value}` : b.source;
            })
    )];
}

//Returns a conditionImpact object if conditions shifted the outcome, otherwise null
function analyzeConditionImpact(
    entry: RollEntry, isSave: boolean, dcBreakdown: StatChange[], modBreakdown: StatChange[], diceMode: DiceMode,
    targetCharacters: Combatant[], activeActor: MaybeCombatant,
): ConditionImpact | null {
    const dcContribution = conditionContribution(dcBreakdown);
    const modContribution = conditionContribution(modBreakdown);
    if (dcContribution === 0 && modContribution === 0) return null;

    const baselineDC = entry.targetDC.value - dcContribution;
    const baselineMod = entry.rollModifier.value - modContribution;

    //For attacks: DC owner is the target, roller is the actor
    //For saves: DC owner is the actor (spell DC), roller is the target (making their save)
    const targetChar = targetCharacters.find(c => c.id === entry.id);
    if (!targetChar) return null;
    const dcOwnerEffects = (isSave ? activeActor : targetChar)?.effects ?? [];
    const modRollerEffects = (isSave ? targetChar : activeActor)?.effects ?? [];

    const actorConditions = conditionSourcesWithLevel(isSave ? dcBreakdown : modBreakdown, isSave ? dcOwnerEffects : modRollerEffects);
    const targetConditions = conditionSourcesWithLevel(isSave ? modBreakdown : dcBreakdown, isSave ? modRollerEffects : dcOwnerEffects);
    if (actorConditions.length === 0 && targetConditions.length === 0) return null;

    const actorContrib = isSave ? dcContribution : modContribution;
    const targetContrib = isSave ? modContribution : dcContribution;
    const base: Omit<ConditionImpact, "damageGain"> = {
        targetId: entry.id, targetName: entry.name, actorName: activeActor?.name,
        actorConditions, targetConditions,
        actorArrow:  actorContrib  >= 0 ? "↑" : "↓",
        targetArrow: targetContrib <= 0 ? "↑" : "↓",
    };

    //Saves use target's POV table (criticalFailure=2x); attacks use actor's POV table (criticalSuccess=2x)
    const multTable = isSave ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;

    if (diceMode === "luck" && entry.diceResult !== undefined && entry.outcomeKey) {
        //Same incapacitation shift as the real roll, so the delta isolates the conditions
        const baselineOutcome = successTable(baselineDC, baselineMod, entry.diceResult, undefined, entry.outcomeShift ?? 0);
        if (baselineOutcome === entry.outcomeKey) return null;
        const toMult = multTable[entry.outcomeKey] ?? 0;
        const fromMult = multTable[baselineOutcome] ?? 0;
        let damageGain: number;
        if (toMult > 0 && entry.resolvedDamage !== undefined) {
            damageGain = Math.round(entry.resolvedDamage * (toMult - fromMult) / toMult);
        } else {
            //Use actual rolled damage when the actual outcome dealt damage; otherwise fall back to average
            damageGain = rawDamageForOutcome(entry.outcomeEffects, entry.outcomeKey) - rawDamageForOutcome(entry.outcomeEffects, baselineOutcome);
        }
        //outcomeKey is already roller's POV (target's POV for saves) - use directly as display keys
        return { ...base, from: baselineOutcome, to: entry.outcomeKey, damageGain };
    }

    if (diceMode === "avg" || diceMode === "choose") {
        const damageEffects = getDamageEffects(entry, diceMode);
        const { chanceOfOutcome: baselineNorm } = likelihoodTable(baselineDC, baselineMod, multTable, undefined, entry.outcomeShift ?? 0, entry.rollAdjust ?? null);
        //chanceOfOutcome is roller's POV (target's POV for saves, actor's POV for attacks)
        const actualNorm = entry.chanceOfOutcome ?? {};
        if (!probsShifted(actualNorm, baselineNorm)) return null;
        return {
            ...base,
            hitMultiplier: successRateMultiplier(actualNorm, baselineNorm, isSave),
            damageGain: computeDamageGain(damageEffects, expectedMultiplier(actualNorm, multTable) - expectedMultiplier(baselineNorm, multTable)),
        };
    }

    return null;
}

/*
    Per-condition isolated impact, one row per applied condition instance, for the session breakdown
    and the per-instance attribution the recap traces back to whoever applied it.
    Returns [{ conditionName, damageGain, instanceId, appliedBy, appliedRound, appliedByAction, onName }].
*/
function analyzePerConditionImpacts(
    entry: RollEntry, isSave: boolean, dcBreakdown: StatChange[], modBreakdown: StatChange[], diceMode: DiceMode,
    targetChar: MaybeCombatant, activeActor: MaybeCombatant,
): PerConditionImpact[] {
    const multTable = isSave ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE;
    const damageEffects = getDamageEffects(entry, diceMode);

    //Attacks: the target owns the DC and the actor owns the roll. Saves invert both.
    const dcOwner = isSave ? activeActor : targetChar;
    const modOwner = isSave ? targetChar : activeActor;

    //Collect each condition's total contribution to DC and mod, split by who is carrying it: the
    //same condition on both sides of a roll is two separate applications, not one.
    const condMap = new Map<string, { condName: string; owner: MaybeCombatant; dcTotal: number; modTotal: number }>();
    const record = (b: StatChange, owner: MaybeCombatant, field: "dcTotal" | "modTotal") => {
        const name = b.source.toLowerCase();
        if (!CONDITION_NAMES.has(name)) return;
        const key = `${name}|${owner?.id ?? "?"}`;
        const totals = condMap.get(key) ?? { condName: name, owner, dcTotal: 0, modTotal: 0 };
        totals[field] += b.valueChange;
        condMap.set(key, totals);
    };
    for (const b of dcBreakdown) record(b, dcOwner, "dcTotal");
    for (const b of modBreakdown) record(b, modOwner, "modTotal");
    if (condMap.size === 0) return [];

    const results: PerConditionImpact[] = [];
    for (const { condName, owner, dcTotal, modTotal } of condMap.values()) {
        const src = (owner?.effects ?? []).find(e => e.slug === condName)?.source ?? null;
        const provenance = {
            instanceId: src?.instanceId ?? null,
            appliedBy: src?.appliedBy ?? null,
            appliedRound: src?.appliedRound ?? null,
            appliedByAction: src?.appliedByAction ?? null,
            //Names what caused it when no combatant did, so flanking stays out of anyone's total
            origin: src?.origin ?? null,
            onName: owner?.name ?? null,
        };
        const withoutDC = entry.targetDC.value - dcTotal;
        const withoutMod = entry.rollModifier.value - modTotal;

        if (diceMode === "luck" && entry.diceResult !== undefined && entry.outcomeKey) {
            const withoutOutcome = successTable(withoutDC, withoutMod, entry.diceResult, undefined, entry.outcomeShift ?? 0);
            if (withoutOutcome === entry.outcomeKey) continue;
            const toMult = multTable[entry.outcomeKey] ?? 0;
            const fromMult = multTable[withoutOutcome] ?? 0;
            let damageGain: number;
            if (toMult > 0 && entry.resolvedDamage !== undefined) {
                damageGain = Math.round(entry.resolvedDamage * (toMult - fromMult) / toMult);
            } else {
                damageGain = rawDamageForOutcome(entry.outcomeEffects, entry.outcomeKey) - rawDamageForOutcome(entry.outcomeEffects, withoutOutcome);
            }
            if (damageGain === 0) continue;
            results.push({ conditionName: condName, damageGain, ...provenance });
        } else if (diceMode === "avg" || diceMode === "choose") {
            const { chanceOfOutcome: withoutNorm } = likelihoodTable(withoutDC, withoutMod, multTable, undefined, entry.outcomeShift ?? 0, entry.rollAdjust ?? null);
            const actualNorm = entry.chanceOfOutcome ?? {};
            if (!probsShifted(actualNorm, withoutNorm)) continue;
            const damageGain = damageGainBetweenMultipliers(
                damageEffects,
                expectedMultiplier(actualNorm, multTable),
                expectedMultiplier(withoutNorm, multTable),
                targetChar,
            );
            if (Math.abs(damageGain) < 1) continue;
            results.push({ conditionName: condName, damageGain, ...provenance });
        }
    }
    return results;
}

/*
    What the target's defences took off this action, and what its vulnerabilities added. Damage the
    recap already reports is what landed; these are the amounts that never reached HP, which the
    contribution view needs to answer "how much damage was removed from the game".
    Immunity is kept apart from resistance because it zeroes an instance rather than reducing it.
*/
function buildDamagePrevented(effects: ActionEffect[]): DamagePrevented {
    const totals: DamagePrevented = { resistance: 0, immunity: 0, tempHP: 0, weakness: 0 };
    (effects ?? []).forEach(eff => {
        if (eff.type !== "damage") return;
        totals.tempHP += eff._tempHPAbsorbed ?? 0;
        (eff._damageModifiers ?? []).forEach(m => {
            //delta is signed from the target's point of view: negative reduced the hit, positive raised it
            if (m.kind === "resistance") totals.resistance += -m.delta;
            else if (m.kind === "immunity") totals.immunity += -m.delta;
            else if (m.kind === "weakness") totals.weakness += m.delta;
        });
    });
    return totals;
}

//Collects per-damage-type modifier info from effects that have _damageModifiers set
function buildDmgModifierInfo(effects: ActionEffect[]): DamageTypeModifiers[] {
    const map: Record<string, DamageTypeModifiers> = {};
    (effects ?? []).forEach(eff => {
        if (eff.type !== "damage" || !eff.damageType || !eff._damageModifiers?.length) return;
        const key = eff.damageType.toLowerCase();
        map[key] ??= { damageType: eff.damageType, mods: [] };
        map[key].mods.push(...eff._damageModifiers);
    });
    return Object.values(map);
}

//Builds a hover tooltip string from effects of a given type that have dice roll data (luck mode only)
function buildEffectTooltip(effects: ActionEffect[], type: "damage" | "healing"): string | null {
    const matching = (effects ?? [])
        .filter(e => e.type === "damage" || e.type === "healing")
        .filter(e => e.type === type && e._diceRolls);
    if (matching.length === 0) return null;
    return matching.map(e => {
        const rolls = e._diceRolls ?? [];
        const bonusRolls = e._bonusRolls ?? [];
        const mod = e._diceModifier ?? 0;
        const mul = e._diceMultiplier ?? 1;
        const rollSum = rolls.reduce((s, r) => s + r, 0);
        const bonusSum = bonusRolls.reduce((s, r) => s + r, 0);
        const preTotal = rollSum + bonusSum + mod;
        const total = Math.max(0, Math.floor(preTotal * mul));
        //Use only the dice portion (no modifier) so the modifier appears once after the rolls
        const bonusDiceStr = e.number.bonusDice ? `+${e.number.bonusDice.numRolled}d${e.number.bonusDice.diceRolled}` : "";
        let expr = `${e.number.numRolled}d${e.number.diceRolled}${bonusDiceStr} [${rolls.join(", ")}]`;
        if (bonusRolls.length > 0) expr += ` + [${bonusRolls.join(", ")}]`;
        if (mod > 0) expr += ` + ${mod}`;
        if (mod < 0) expr += ` ${mod}`;
        if (mul !== 1) expr += ` = ${preTotal} *${mul} = ${total}`;
        else           expr += ` = ${total}`;
        return expr;
    }).join(" | ");
}

//Builds the rollOutcome summary: outcome key, dice result, thresholds, MAP, and off-guard benefit
function buildRollOutcome(entry: RollEntry, isSave: boolean, modBreakdown: StatChange[], offGuardShift: number) {
    //For avg/choose, find the most likely outcome; chanceOfOutcome is roller's POV, use it directly
    //undefined when a real dice result already exists (luck mode)
    let avgOutcomeKey: Outcome | undefined;
    if (entry.outcomeKey === undefined) {
        const probs = entry.chanceOfOutcome ?? {};
        avgOutcomeKey = OUTCOME_KEYS.reduce((b, key) => (probs[key] ?? 0) > (probs[b] ?? 0) ? key : b);
    }
    //cf/f are the maximum die faces for that tier; s/cs are the minimum - all display as ≤ or ≥ respectively
    const threshold = entry.targetDC.value - entry.rollModifier.value;
    const thresholds = { cf: threshold - CRIT_THRESHOLD_SHIFT, f: threshold - 1, s: threshold, cs: threshold + CRIT_THRESHOLD_SHIFT };
    const mapEntry = modBreakdown.find(b => b.source === "MAP");
    const mapPenalty = mapEntry ? Math.abs(mapEntry.valueChange) : 0;
    const diceTooltip = buildEffectTooltip(entry.effects, "damage");
    const healingTooltip = buildEffectTooltip(entry.effects, "healing");
    //outcomeKey is already roller's POV (target's POV for saves) - no flip needed
    return { outcomeKey: entry.outcomeKey, diceResult: entry.diceResult, avgOutcomeKey, thresholds, offGuardBenefit: offGuardShift, mapPenalty, isSave, diceTooltip, healingTooltip, avgDamage: entry.avgDamage, avgHealing: entry.avgHealing };
}

//Returns { [targetId]: { conditionImpacts, counterfactualImpacts, rollOutcome } }
//rng: the run's damage stream, so the hypothetical dice a counterfactual rolls reproduce with the fight
export function collectStats(
    actionInfo: ActionEntry[], diceMode: DiceMode, targetCharacters: Combatant[] = [], activeActor: Combatant | null = null,
    rng = Math.random,
): Record<string, TargetStats> {
    const byTarget: Record<string, TargetStats> = {};
    const ensure = (id: string) => {
        byTarget[id] ??= { conditionImpacts: [], counterfactualImpacts: [], perConditionImpacts: [], actorAugmentImpacts: [], rollOutcome: null, rawDamage: 0, rawHealing: 0, diceTooltip: null, healingTooltip: null, damagePrevented: { resistance: 0, immunity: 0, tempHP: 0, weakness: 0 } };
        return byTarget[id];
    };

    for (const entry of actionInfo) {
        //Counted for every entry type, automatic actions as well as rolls
        if (entry.id) {
            const tgt = ensure(entry.id);
            tgt.rawDamage += entry.rawDamage ?? 0;
            tgt.rawHealing += entry.rawHealing ?? 0;
            const dt = buildEffectTooltip(entry.effects, "damage");
            if (dt) tgt.diceTooltip = tgt.diceTooltip ? `${tgt.diceTooltip} | ${dt}` : dt;
            const ht = buildEffectTooltip(entry.effects, "healing");
            if (ht) tgt.healingTooltip = tgt.healingTooltip ? `${tgt.healingTooltip} | ${ht}` : ht;
            const dmgMods = buildDmgModifierInfo(entry.effects);
            if (dmgMods.length > 0) tgt.dmgModifierInfo = dmgMods;
            //Accumulated, not overwritten: a target can appear in several entries of one action
            const prevented = buildDamagePrevented(entry.effects);
            for (const kind of ["resistance", "immunity", "tempHP", "weakness"] as const) {
                tgt.damagePrevented[kind] += prevented[kind];
            }

            //Actor self-buff Strike augments (Finisher/Precise Strike, Rage, Sneak Attack, ...) so the
            //recap can attribute the bonus damage. Tagged _augment by the strike-rider injectors.
            (entry.effects ?? []).forEach(e => {
                if (e.type === "damage" && e._augment && e._rawDamage && e._rawDamage > 0) {
                    tgt.actorAugmentImpacts.push({ label: e._augment.label, source: e._augment.source, damage: Math.round(e._rawDamage) });
                }
            });
        }

        if (entry.actionType !== "roll") continue;

        const tgt = ensure(entry.id);
        const isSave = entry.reverseOutcome ?? (entry.targetDC?.name !== "ac");
        const dcBreakdown = entry.targetDC?.breakdown ?? [];
        const modBreakdown = entry.rollModifier?.breakdown ?? [];

        const condImpact = analyzeConditionImpact(entry, isSave, dcBreakdown, modBreakdown, diceMode, targetCharacters, activeActor);
        if (condImpact) tgt.conditionImpacts.push(condImpact);

        const targetChar = targetCharacters.find(c => c.id === entry.id);
        const perCond = analyzePerConditionImpacts(entry, isSave, dcBreakdown, modBreakdown, diceMode, targetChar, activeActor);
        if (perCond.length > 0) tgt.perConditionImpacts.push(...perCond);

        const counterfactuals = analyzeCounterfactuals(entry, isSave, dcBreakdown, modBreakdown, diceMode, activeActor?.name, targetChar, rng);
        if (counterfactuals.length > 0) tgt.counterfactualImpacts.push(...counterfactuals);

        tgt.rollOutcome = buildRollOutcome(entry, isSave, modBreakdown, offGuardBenefit(entry, isSave, dcBreakdown, modBreakdown, targetChar));
    }

    return byTarget;
}
