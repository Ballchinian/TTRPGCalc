import { useGameDataStore } from "../../../../store/gameDataStore";
import { manageOffGuardFrontend } from "../../../utility/manageOffGuard";

const copyOf = (c) => ({ ...c, effects: [...(c.effects || [])], offGuardSources: [...(c.offGuardSources || [])] });

export const setManualOffGuard = (c, op, round) => manageOffGuardFrontend(copyOf(c), "manual", op, { round });

//Conditions such as prone grant off-guard for as long as they last
export function syncOffGuard(c, slug, op) {
    if (!useGameDataStore.getState().offGuardActions.includes(slug)) return c;
    return manageOffGuardFrontend(copyOf(c), slug, op);
}
