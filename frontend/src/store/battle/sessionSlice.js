import { initialState } from "./initialState";

const { ownerUserID: _owner, settings: _settings, ...freshBattle } = initialState;

export const createSessionSlice = (set, get) => ({
    updateSetting: (key, value) => set(state => {
        const settings = { ...state.settings, [key]: value };
        //Switching dice mode clears the log since results are mode-specific
        return { settings, ...(key === "diceMode" && { log: {} }) };
    }),

    //null detaches the battle from its saved slot, so the next Save starts a new one
    setLoadedBattle: (loadedBattle) => set({ loadedBattle }),

    setLastSavedSignature: (lastSavedSignature) => set({ lastSavedSignature }),

    //Wipes a persisted battle that belongs to another account. Returns whether it did, so the caller
    //can clear the recap with it.
    claimForUser: (userID) => {
        const prev = get().ownerUserID;
        const changed = !!prev && !!userID && prev !== userID;
        if (changed) get().resetBattle();
        set({ ownerUserID: userID });
        return changed;
    },

    //Leaves the recap alone, which recapStore clears
    resetBattle: () => set(freshBattle),
});
