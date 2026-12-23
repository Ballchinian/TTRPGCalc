import { useGameDataStore } from "../../../../store/gameDataStore";
import { manageOffGuardFrontend } from "../../../utility/manageOffGuard";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";

type Operation = "add" | "remove";

const copyOf = (c: Combatant): Combatant => ({ ...c, effects: [...(c.effects || [])], offGuardSources: [...(c.offGuardSources || [])] });

export const setManualOffGuard = (c: Combatant, op: Operation, round: number) => manageOffGuardFrontend(copyOf(c), "manual", op, { round });

//Conditions such as prone grant off-guard for as long as they last
export function syncOffGuard(c: Combatant, slug: string, op: Operation) {
    if (!useGameDataStore.getState().offGuardActions.includes(slug)) return c;
    return manageOffGuardFrontend(copyOf(c), slug, op);
}
