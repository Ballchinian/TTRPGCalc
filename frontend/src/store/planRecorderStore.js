import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
    What was actually asked of the resolver, recorded as a fight is played.

    A saved battle records results, not inputs: a recap entry carries the action's name, the target's
    name and what happened to them, and none of the answers given at confirm time. So a plan cannot be
    derived from a recap afterwards and has to be recorded as the fight happens, which is what this is.

    Kept apart from the recap rather than added to it. The recap is a reading of what happened and is
    already the largest thing this app writes to localStorage; this is the inputs, it is small, and the
    two answer different questions. Cleared with the battle, because a take belongs to the fight it was
    taken in.
*/

const MAX_TAKES = 400;

export const usePlanRecorderStore = create(
    persist(
        (set) => ({
            takes: [],

            /*
                One resolve request, as it was sent. Recorded after the server confirms, so a refused
                action is not recorded as a decision the player made.
            */
            record: (take) => set(state => ({
                //Capped rather than unbounded: a long fight should not be able to fill the quota
                takes: [...state.takes, take].slice(-MAX_TAKES),
            })),

            clearTakes: () => set({ takes: [] }),
        }),
        {
            name: 'planRecorder_v1',
            partialize: (state) => ({ takes: state.takes }),
        }
    )
);
