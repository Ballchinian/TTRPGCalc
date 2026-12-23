import { DAMAGE_TYPES } from "../../data/damageTypes.ts";
import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import type { ActionEffect, ActionModule } from "../../types/action.ts";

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
