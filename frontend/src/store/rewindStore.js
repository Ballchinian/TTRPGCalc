import { create } from "zustand";
import { useBattleStore } from "./battleStore";

export const MAX_REWIND_STEPS = 25;

let nextStepId = 0;

function captureState() {
    const { parties, round, initiative, log, target } = useBattleStore.getState();
    const { activeActor, selectedTargetCharacters } = target;
    return { parties, round, initiative, log, activeActor, selectedTargetCharacters };
}

const restoreState = ({ activeActor, selectedTargetCharacters, ...battle }) => useBattleStore.setState({
    ...battle,
    target: { mode: null, activeActor, selectedTargetCharacters },
    error: "",
    pendingAction: null,
    pendingNichePrompts: [],
    expiringConditions: [],
    persistCheckResults: [],
});

export const useRewindStore = create((set, get) => ({
    steps: [],

    capture: (label) => set(({ steps }) => {
        const step = { id: ++nextStepId, label, round: useBattleStore.getState().round ?? 1, state: captureState() };
        return { steps: [...steps, step].slice(-MAX_REWIND_STEPS) };
    }),

    rewindTo: (id) => {
        const { steps } = get();
        const index = steps.findIndex(s => s.id === id);
        if (index === -1) return;
        restoreState(steps[index].state);
        set({ steps: steps.slice(0, index) });
    },

    stepBack: () => {
        const { steps, rewindTo } = get();
        const last = steps.at(-1);
        if (last) rewindTo(last.id);
    },

    clearRewind: () => set({ steps: [] }),
}));
