import { DAMAGE_TYPES } from "../../data/damageTypes.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import type { ActionEffect, ActionModule } from "../../types/action.ts";

//Versatile weapons let the attacker pick the damage type at attack time. Overrides the weapon's base
//physical damage effects to the chosen type, leaving crit-spec / precision-rider / persistent effects
//(e.g. bleed) alone. Returns the action unchanged for a missing or unrecognised type.
export function applyVersatileDamageType<Action extends ActionModule>(dbAction: Action, chosenType: string | null | undefined): Action {
    if (!chosenType || dbAction?.category !== "weapon" || !dbAction.outcomes) return dbAction;
    if (!DAMAGE_TYPES.includes(chosenType)) return dbAction;
    const patch = (effects: ActionEffect[]) => effects.map(e =>
        (e.type === "damage" && !e._critSpec && !e._classRider && e.category !== "persistent")
            ? { ...e, damageType: chosenType }
            : e
    );
    return { ...dbAction, outcomes: mapOutcomes(dbAction.outcomes, o => ({ ...o, effects: patch(o?.effects ?? []) })) };
}
