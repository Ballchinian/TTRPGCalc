import { initialState } from "./initialState";
import type { GetBattle, SessionActions, SetBattle } from "./battleState";

const { ownerUserID: _owner, settings: _settings, ...freshBattle } = initialState;

export const createSessionSlice = (set: SetBattle, get: GetBattle): SessionActions => ({
    updateSetting: (key, value) => set(state => ({
        settings: { ...state.settings, [key]: value },
        ...(key === "diceMode" && { log: {} }),
    })),

    claimForUser: (userID) => {
        const previous = get().ownerUserID;
        const isNewUser = !!previous && !!userID && previous !== userID;
        if (isNewUser) get().resetBattle();
        set({ ownerUserID: userID });
        return isNewUser;
    },

    resetBattle: () => set(freshBattle),
});
