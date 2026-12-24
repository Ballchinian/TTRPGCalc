import { rollAdjustment } from "../actions/fortune.ts";
import { PATHFINDER_ROLL, type D20Rules } from "../../utility/successTable.ts";
import type { HouseRules } from "../../data/houseRules.ts";
import type { TraitProfile } from "../actions/traitModules/traitModules.ts";
import type { ActionEffect, PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";

const OFF_GUARD = "off-guard";

export const attackRoll = ({ beatByTen, naturalTwenty }: HouseRules): D20Rules => ({ ...PATHFINDER_ROLL, beatByTen, naturalTwenty });

//The condition stays on the creature, because Sneak Attack looks for it
export const ignoredPenalty = ({ flanking }: HouseRules) => (flanking === "advantage" ? OFF_GUARD : null);

const isOffGuardTo = ({ effects }: Combatant, attackerId: string) =>
    (effects ?? []).some(e => e.slug === OFF_GUARD && (!e.against || e.against.includes(attackerId)));

export const attackAdjustment = ({ fortune, misfortune }: TraitProfile, { flanking }: HouseRules, actor: Combatant, target: Combatant) =>
    rollAdjustment({ fortune: fortune || (flanking === "advantage" && isOffGuardTo(target, actor.id)), misfortune });

//Dice that are added after the doubling carry a multiplier of 1 already
function withDoubledDice(effect: ActionEffect): ActionEffect {
    if (effect.type !== "damage" || (effect.multiplier ?? 2) !== 2) return effect;
    const { numRolled, bonusDice } = effect.number;
    return {
        ...effect, multiplier: 1,
        number: { ...effect.number, numRolled: 2 * numRolled, ...(bonusDice && { bonusDice: { ...bonusDice, numRolled: 2 * bonusDice.numRolled } }) },
    };
}

export function withCriticalDamage(action: PreparedAction, { criticalDamage }: HouseRules): PreparedAction {
    const critical = action.outcomes?.criticalSuccess;
    if (criticalDamage === "total" || !critical) return action;
    return { ...action, outcomes: { ...action.outcomes, criticalSuccess: { ...critical, effects: (critical.effects ?? []).map(withDoubledDice) } } };
}
