import { initialState } from "./initialState";

const { ownerUserID: _owner, settings: _settings, ...freshBattle } = initialState;

export const createSessionSlice = (set, get) => ({
    updateSetting: (key, value) => set(state => {
        const settings = { ...state.settings, [key]: value };
        //Switching dice mode clears the log since results are mode-specific
        return { settings, ...(key === "diceMode" && { log: {} }) };
    }),

    //Wipes a persisted battle that belongs to another account. Returns whether it did, so the caller
    //can clear the rewind steps with it.
    claimForUser: (userID) => {
        const prev = get().ownerUserID;
        const changed = !!prev && !!userID && prev !== userID;
        if (changed) get().resetBattle();
        set({ ownerUserID: userID });
        return changed;
    },

    resetBattle: () => set(freshBattle),
});
