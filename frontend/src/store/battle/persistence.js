import { RECAP_TOGGLE_DEFAULTS } from "../../data/recapViews";

export const persistence = {
    //_v2: bumped when the stored shape changed (Foundry-aligned outcome keys, damage
    //category, slug/value conditions, namespaced stats) - discards incompatible old state
    name: 'battleData_v2',
    /*
        version 1: the Rotation Lab / Action Builder was removed - coerce its dice mode back
        to "avg" and drop the stale actionBuilder plan data from any persisted battle.
        version 2: recap toggles moved into settings, so a battle saved before that has none.
        persist replaces the whole settings object, which is why a missing nested key cannot
        be left to the defaults. showDamageModifiers was the one recap toggle that already
        persisted; it is now recapToggles.dmgModifiers, so its old value is carried over.
        version 3: off-guard became one hypothesis among several, so the offGuard toggle is
        now hypotheticals. Same row, wider contents, so the stored setting carries over.
    */
    version: 3,
    migrate: (persisted) => {
        if (!persisted) return persisted;
        if (persisted.settings?.diceMode === "actionBuilder") {
            persisted.settings = { ...persisted.settings, diceMode: "avg" };
        }
        if (!persisted.settings?.recapToggles) {
            persisted.settings = {
                ...persisted.settings,
                recapToggles: {
                    ...RECAP_TOGGLE_DEFAULTS,
                    dmgModifiers: persisted.settings?.showDamageModifiers ?? RECAP_TOGGLE_DEFAULTS.dmgModifiers,
                },
            };
        }
        if (persisted.settings?.recapToggles && !("hypotheticals" in persisted.settings.recapToggles)) {
            const { offGuard, ...rest } = persisted.settings.recapToggles;
            persisted.settings = {
                ...persisted.settings,
                recapToggles: { ...rest, hypotheticals: offGuard ?? RECAP_TOGGLE_DEFAULTS.hypotheticals },
            };
        }
        delete persisted.settings?.showDamageModifiers;
        delete persisted.actionBuilder;
        return persisted;
    },
    //Only persist the state shape, not the action functions
    partialize: (state) => ({
        ownerUserID: state.ownerUserID,
        parties: state.parties,
        target: {
            activeActor: state.target.activeActor,
            selectedTargetCharacters: state.target.selectedTargetCharacters,
            //mode excluded: UI selection mode that must reset on reload
        },
        action: {
            selected: state.action.selected,
            selectedType: state.action.selectedType,
            targetType: state.action.targetType,
            //choosing excluded: transient search-picker visibility flag
        },
        settings: state.settings,
        round: state.round,
        //Initiative order is battle data - persist it with the battle
        initiative: state.initiative,
        //Which saved slot this battle came from, so Save still defaults correctly after a reload
        loadedBattle: state.loadedBattle,
        //Persisted alongside it so a refresh does not read an untouched battle as unsaved work
        lastSavedSignature: state.lastSavedSignature,
        //log, error, pendingAction, expiringConditions, persistCheckResults excluded: transient UI state
    }),
};
