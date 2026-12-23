import { create } from "zustand";
import { useBattleStore } from "./battleStore";
import type { BattleState } from "./battle/battleState";

type Snapshot = Pick<BattleState, "parties" | "round" | "initiative" | "log">
    & Pick<BattleState["target"], "activeActor" | "selectedTargetCharacters">;

export interface RewindStep {
    id: number;
    label: string;
    round: number;
    state: Snapshot;
}

interface RewindStore {
    steps: RewindStep[];
    capture: (label: string) => void;
    rewindTo: (id: number) => void;
    stepBack: () => void;
    clearRewind: () => void;
}

export const MAX_REWIND_STEPS = 25;

let nextStepId = 0;

function captureState(): Snapshot {
    const { parties, round, initiative, log, target } = useBattleStore.getState();
    const { activeActor, selectedTargetCharacters } = target;
    return { parties, round, initiative, log, activeActor, selectedTargetCharacters };
}

const restoreState = ({ activeActor, selectedTargetCharacters, ...battle }: Snapshot) => useBattleStore.setState({
    ...battle,
    target: { mode: null, activeActor, selectedTargetCharacters },
    error: "",
    pendingAction: null,
    pendingNichePrompts: [],
    expiringConditions: [],
    persistCheckResults: [],
});

export const useRewindStore = create<RewindStore>()((set, get) => ({
    steps: [],

    capture: (label) => set(({ steps }) => {
        const step = { id: ++nextStepId, label, round: useBattleStore.getState().round ?? 1, state: captureState() };
        return { steps: [...steps, step].slice(-MAX_REWIND_STEPS) };
    }),

    rewindTo: (id) => {
        const { steps } = get();
        const step = steps.find(s => s.id === id);
        if (!step) return;
        restoreState(step.state);
        set({ steps: steps.slice(0, steps.indexOf(step)) });
    },

    stepBack: () => {
        const { steps, rewindTo } = get();
        const last = steps.at(-1);
        if (last) rewindTo(last.id);
    },

    clearRewind: () => set({ steps: [] }),
}));
