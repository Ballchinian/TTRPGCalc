import { create } from 'zustand';
import { persist } from 'zustand/middleware';

//Persisted separately from battleData so recap survives round resets and page refreshes.
//Cleared explicitly via clearRecap (the "New Encounter" button).
export const useRecapStore = create(
    persist(
        (set) => ({
            recapHistory: {},

            addEntry: (round, entry) => set(state => {
                const updated = {
                    ...state.recapHistory,
                    [round]: [...(state.recapHistory[round] ?? []), entry],
                };
                //Cap at 20 rounds to keep localStorage usage bounded
                const keys = Object.keys(updated).map(Number).sort((a, b) => a - b);
                if (keys.length > 20) delete updated[keys[0]];
                return { recapHistory: updated };
            }),

            //Attach a crit spec result to the entry for actionId. Falls back to the last entry of the
            //round for recaps stored before entries carried an id, which is what this used to assume
            //for every attachment: correct only while prompts resolve before the next action starts.
            appendCritSpec: (round, actionId, impact) => set(state => {
                const entries = state.recapHistory[round];
                if (!entries?.length) return state;
                const idx = actionId ? entries.findIndex(e => e.actionId === actionId) : -1;
                const targetIdx = idx === -1 ? entries.length - 1 : idx;
                const target = entries[targetIdx];
                const updatedEntry = { ...target, critSpecImpacts: [...(target.critSpecImpacts ?? []), impact] };
                const updatedEntries = entries.map((e, i) => i === targetIdx ? updatedEntry : e);
                return { recapHistory: { ...state.recapHistory, [round]: updatedEntries } };
            }),

            clearRecap: () => set({ recapHistory: {} }),
        }),
        { name: 'battleRecap_v2' } //_v2: stored recap shape changed (see battleData_v2)
    )
);
