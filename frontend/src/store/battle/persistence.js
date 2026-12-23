const REMOVED_KEYS = ["loadedBattle", "lastSavedSignature", "actionBuilder"];
const REMOVED_SETTINGS = ["recapToggles", "showDamageModifiers", "capOverkill"];

function migrate(persisted) {
    if (!persisted) return persisted;
    if (persisted.settings?.diceMode === "actionBuilder") {
        persisted.settings = { ...persisted.settings, diceMode: "avg" };
    }
    REMOVED_SETTINGS.forEach(key => { delete persisted.settings?.[key]; });
    REMOVED_KEYS.forEach(key => { delete persisted[key]; });
    return persisted;
}

export const persistence = {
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
