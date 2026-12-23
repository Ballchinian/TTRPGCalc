import type { PersistOptions } from "zustand/middleware";
import type { BattleState, BattleStore } from "./battleState";

type SavedBattle = Pick<BattleState, "ownerUserID" | "parties" | "settings" | "round" | "initiative"> & {
    target: Pick<BattleState["target"], "activeActor" | "selectedTargetCharacters">;
    action: Pick<BattleState["action"], "selected" | "selectedType" | "targetType">;
};

//What an earlier version of the app left in the browser
type StoredBattle = Record<string, unknown> & { settings?: Record<string, unknown> };

const REMOVED_KEYS = ["loadedBattle", "lastSavedSignature", "actionBuilder"];
const REMOVED_SETTINGS = ["recapToggles", "showDamageModifiers", "capOverkill"];

function migrate(stored: unknown) {
    const persisted = stored as StoredBattle | null | undefined;
    if (!persisted) return stored as SavedBattle;
    if (persisted.settings?.diceMode === "actionBuilder") {
        persisted.settings = { ...persisted.settings, diceMode: "avg" };
    }
    REMOVED_SETTINGS.forEach(key => { delete persisted.settings?.[key]; });
    REMOVED_KEYS.forEach(key => { delete persisted[key]; });
    return persisted as unknown as SavedBattle;
}

export const persistence: PersistOptions<BattleStore, SavedBattle> = {
    name: "battleData_v2",
    version: 5,
    migrate,
    partialize: ({ ownerUserID, parties, target, action, settings, round, initiative }) => ({
        ownerUserID,
        parties,
        target: { activeActor: target.activeActor, selectedTargetCharacters: target.selectedTargetCharacters },
        action: { selected: action.selected, selectedType: action.selectedType, targetType: action.targetType },
        settings,
        round,
        initiative,
    }),
};
