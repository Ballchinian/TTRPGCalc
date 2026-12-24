import { OUTCOME_KEYS, type Outcome } from "../../data/outcomeDefs.ts";
import { avgOfDice, exactAvgOfDice } from "../../utility/diceUtils.ts";
import likelihoodTable from "../../utility/likelihoodTable.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import successTable, { outcomeFaces, type D20Rules } from "../../utility/successTable.ts";
import { keptRoll, rollCount, type RollAdjust } from "../actions/fortune.ts";
import { incapacitationShift } from "../actions/incapacitation.ts";
import { PURPOSES, rollD20, slotOf, type Purpose, type RoundStreams } from "../encounter/rng.ts";
import { multiplierTableFor, outcomeMultiplier } from "./outcomeMultipliers.ts";
import { mostLikelyOutcome } from "./rollOutcomes.ts";
import { isSpell } from "./spellResistance.ts";
import type { TargetRoll } from "./targetRolls.ts";
import type { ActionEffect, AmountEffect, PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { Chances, DiceMode, RollEntry } from "../../types/resolution.ts";

export interface RolledAction {
    action: PreparedAction;
    actor: Combatant;
    diceMode: DiceMode;
    isSave: boolean;
    critThreshold: number;
    incapacitation: boolean;
    rollAdjust: RollAdjust | null;
    d20: D20Rules;
    castRank: number | null;
    purpose: Purpose;
    rng: RoundStreams | null;
}

const isAmount = (effect: ActionEffect): effect is AmountEffect => effect.type === "damage" || effect.type === "healing";

const effectsOf = (action: PreparedAction, key: Outcome) => action.outcomes?.[key]?.effects ?? [];

function luckRoll({ target, targetDC, rollModifier }: TargetRoll, outcomeShift: number, rolled: RolledAction): Partial<RollEntry> {
    const { action, actor, isSave, critThreshold, rollAdjust, rng, d20 } = rolled;
    const stream = isSave ? rng?.for(slotOf(target), PURPOSES.SAVE) : rng?.for(slotOf(actor), rolled.purpose);
    const diceRolls = Array.from({ length: rollCount(rollAdjust) }, () => rollD20(stream));
    const diceResult = action.attackRollOverride || keptRoll(rollAdjust, diceRolls);
    const outcomeKey = successTable(targetDC.value, rollModifier.value, diceResult, critThreshold, outcomeShift, d20);
    return {
        diceResult, outcomeKey,
        ...(rollAdjust && { diceRolls }),
        effects: effectsOf(action, outcomeKey)
            .map(e => (isAmount(e) ? { ...e, multiplier: outcomeMultiplier(e, outcomeKey, isSave) } : e)),
    };
}

function choices({ action, isSave }: RolledAction): Partial<RollEntry> {
    const resolved = (effect: ActionEffect, key: Outcome): ActionEffect => {
        if (!isAmount(effect)) return effect;
        if (effect.type === "damage" && effect.category === "persistent") return { ...effect, resolvedValue: 0 };
        const multiplier = outcomeMultiplier(effect, key, isSave);
        return { ...effect, resolvedValue: avgOfDice(effect.number, multiplier), exactValue: exactAvgOfDice(effect.number, multiplier) };
    };
    return {
        isChooseMode: true,
        resolvedOutcomes: mapOutcomes(action.outcomes, (outcome, key) => (outcome?.effects ?? []).map(e => resolved(e, key))),
    };
}

const isPersistent = (effect: ActionEffect) => effect.type === "damage" && effect.category === "persistent";

//Amounts are weighted across every outcome, while anything that lasts cannot be partly applied and comes from the likeliest one
function averages(chances: Chances, { action, isSave }: RolledAction): Partial<RollEntry> {
    const mostLikelyKey = mostLikelyOutcome(chances);
    const amounts = OUTCOME_KEYS.flatMap(key => {
        const chance = chances[key] ?? 0;
        if (chance <= 0) return [];
        return effectsOf(action, key).filter(isAmount).filter(e => !isPersistent(e)).map(e => (
            { ...e, _outcomeKey: key, _outcomeChance: chance, avgMultiplier: chance * outcomeMultiplier(e, key, isSave) }));
    });
    const landing = effectsOf(action, mostLikelyKey).filter(e => !isAmount(e) || isPersistent(e))
        .map(e => (isAmount(e) ? { ...e, avgMultiplier: outcomeMultiplier(e, mostLikelyKey, isSave) } : e));
    return { mostLikelyKey, effects: [...amounts, ...landing] };
}

export function rollEntry(roll: TargetRoll, rolled: RolledAction): RollEntry {
    const { target, targetDC, rollModifier } = roll;
    const { action, actor, diceMode, isSave, critThreshold, incapacitation, rollAdjust, castRank, d20 } = rolled;
    const targetGain = incapacitationShift({ incapacitation, castRank, actorLevel: actor.level, targetLevel: target.level });
    //Outcomes are named for whoever rolls, so a gain for the target of an attack is a loss for the roller
    const outcomeShift = isSave ? targetGain : -targetGain;
    const { totalAvgMultiplier, chanceOfOutcome } = likelihoodTable(
        targetDC.value, rollModifier.value, multiplierTableFor(isSave), critThreshold, outcomeShift, rollAdjust, d20,
    );
    return {
        id: target.id, name: target.name, actionType: "roll", activeActorName: actor.name, actionName: action.name ?? "?",
        targetDC, rollModifier, reverseOutcome: isSave, effects: [], chanceOfOutcome, totalAvgMultiplier,
        outcomeEffects: action.outcomes ?? {},
        outcomeFaces: outcomeFaces(targetDC.value, rollModifier.value, critThreshold, outcomeShift, d20),
        ...(castRank !== null && { castRank }),
        ...(isSpell(action) && { fromSpell: true }),
        ...(targetGain > 0 && { incapacitated: true }),
        ...(rollAdjust && { rollAdjust }),
        ...(diceMode === "luck" && luckRoll(roll, outcomeShift, rolled)),
        ...(diceMode === "choose" && choices(rolled)),
        ...(diceMode === "avg" && averages(chanceOfOutcome, rolled)),
    };
}
