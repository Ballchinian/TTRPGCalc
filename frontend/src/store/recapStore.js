import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
    How many rounds of recap are kept, oldest dropped first. localStorage is the constraint: an entry
    carries its targets, tooltips and per-condition impacts, so the whole history is the largest thing
    the app stores. Was 20, which a long fight passes while the early rounds are still the ones a
    debuff question is about; dropping one is now recorded in droppedRounds and said out loud.
*/
export const MAX_RECAP_ROUNDS = 50;

//Persisted separately from battleData so recap survives round resets and page refreshes.
//Cleared explicitly via clearRecap (the "New Encounter" button).
export const useRecapStore = create(
    persist(
        (set) => ({
            recapHistory: {},
            //Round numbers that fell off the front, oldest first. Never trimmed: the point is to be
            //able to say which rounds are missing, and the list is one number per dropped round.
            droppedRounds: [],

            addEntry: (round, entry) => set(state => {
                const updated = {
                    ...state.recapHistory,
                    [round]: [...(state.recapHistory[round] ?? []), entry],
                };
                const keys = Object.keys(updated).map(Number).sort((a, b) => a - b);
                const dropped = keys.slice(0, Math.max(0, keys.length - MAX_RECAP_ROUNDS));
                dropped.forEach(r => delete updated[r]);
                return {
                    recapHistory: updated,
                    droppedRounds: dropped.length > 0 ? [...state.droppedRounds, ...dropped] : state.droppedRounds,
                };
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

            clearRecap: () => set({ recapHistory: {}, droppedRounds: [] }),
        }),
        { name: 'battleRecap_v2' } //_v2: stored recap shape changed (see battleData_v2)
    )
);

//"rounds 1-3" / "rounds 1, 2 and 5" - a run of consecutive numbers reads better as a range
export function describeDroppedRounds(droppedRounds = []) {
    const rounds = [...new Set(droppedRounds)].sort((a, b) => a - b);
    if (rounds.length === 0) return null;
    if (rounds.length === 1) return `Round ${rounds[0]} is`;
    const isRun = rounds[rounds.length - 1] - rounds[0] === rounds.length - 1;
    if (isRun) return `Rounds ${rounds[0]}-${rounds[rounds.length - 1]} are`;
    return `Rounds ${rounds.slice(0, -1).join(", ")} and ${rounds[rounds.length - 1]} are`;
}
