import { create } from 'zustand';
import { useBattleStore } from './battleStore';

/*
    Step-back history for the battle. One snapshot per resolved action and per round end, taken just
    before the change lands, so stepping back to an entry restores the fight as it stood before that
    entry ran.

    The steps that were undone are dropped rather than kept, because after a different action they no
    longer describe this battle.

    Deliberately not persisted: a step holds both parties, so storing twenty five of them would take
    twenty five times the room the battle itself does.

    Hand edits on a character card (health, conditions, off-guard) are not snapshotted. They are
    usually the repair rather than the thing being repaired, and one step per keystroke would bury
    the actions the list exists to show.
*/

//Steps kept, oldest dropped first
export const MAX_REWIND_STEPS = 25;

let nextStepId = 0;

/*
    Everything a step back has to put back. Transient state is left out on purpose: an unresolved
    pendingAction, an open prompt or a half-entered target mode would be restored mid-flight, and
    the next click rebuilds all of it anyway.
*/
function captureState() {
    const battle = useBattleStore.getState();
    return {
        parties: battle.parties,
        round: battle.round,
        initiative: battle.initiative,
        log: battle.log,
        activeActor: battle.target.activeActor,
        selectedTargetCharacters: battle.target.selectedTargetCharacters,
    };
}

function restoreState(snapshot) {
    useBattleStore.setState({
        parties: snapshot.parties,
        round: snapshot.round,
        initiative: snapshot.initiative,
        log: snapshot.log,
        target: {
            mode: null,
            activeActor: snapshot.activeActor,
            selectedTargetCharacters: snapshot.selectedTargetCharacters,
        },
        error: "",
        pendingAction: null,
        pendingNichePrompts: [],
        expiringConditions: [],
        persistCheckResults: [],
    });
}

export const useRewindStore = create((set, get) => ({
    //Oldest first. Each { id, label, round, state }
    steps: [],

    //Called immediately before a change lands; `label` names the change that is about to happen
    capture: (label) => set(state => {
        const step = { id: ++nextStepId, label, round: useBattleStore.getState().round ?? 1, state: captureState() };
        return { steps: [...state.steps, step].slice(-MAX_REWIND_STEPS) };
    }),

    //Puts the battle back as it stood before `id` ran, and drops that step and everything after it
    rewindTo: (id) => {
        const { steps } = get();
        const index = steps.findIndex(s => s.id === id);
        if (index === -1) return;
        restoreState(steps[index].state);
        set({ steps: steps.slice(0, index) });
    },

    stepBack: () => {
        const { steps, rewindTo } = get();
        const last = steps[steps.length - 1];
        if (last) rewindTo(last.id);
    },

    //Called wherever the battle is replaced outright: loading the example, resetting, or another user claiming it
    clearRewind: () => set({ steps: [] }),
}));
