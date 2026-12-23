import { startTurn } from "../../../../backend/modules/encounter/turn.ts";
import { combatantsOf, memberOf, partyOf } from "./combatants";

const NO_ACTION = { selected: "", selectedType: "", targetType: "", choosing: false };
const TAKES_TARGETS = ["single", "aoe"];

const withoutThisTurnsEffects = (char) => ({
    ...char,
    effects: (char.effects || []).filter(e => e.duration?.type !== "currentTurn"),
});

function leaveTurn(parties, previous) {
    const reset = (char) => (char.id === previous?.id ? { ...char, mapAttacks: 0, spentRiders: [] } : char);
    const left = previous ? { ...parties, [partyOf(previous.side)]: parties[partyOf(previous.side)].map(reset) } : parties;
    return { heroes: left.heroes.map(withoutThisTurnsEffects), foes: left.foes.map(withoutThisTurnsEffects) };
}

function pickActor(state, ref) {
    const previous = state.target.activeActor;
    const parties = previous?.id === ref.id ? state.parties : leaveTurn(state.parties, previous);
    const { expiring } = startTurn({
        combatants: combatantsOf(parties),
        round: state.round,
        actorId: ref.id,
        settings: state.settings,
    });
    return {
        parties,
        target: { ...state.target, activeActor: memberOf(state.parties, ref) || ref, mode: null },
        expiringConditions: expiring,
    };
}

function toggleTarget({ parties, target, action }, ref) {
    const picked = target.selectedTargetCharacters;
    const isRef = (c) => c.side === ref.side && c.id === ref.id;
    if (picked.some(isRef)) {
        return { target: { ...target, selectedTargetCharacters: picked.filter(c => !isRef(c)) } };
    }
    const added = memberOf(parties, ref) || ref;
    return {
        target: action.targetType === "single"
            ? { ...target, selectedTargetCharacters: [added], mode: null }
            : { ...target, selectedTargetCharacters: [...picked, added] },
    };
}

//A click with no mode set never moves the turn, because that would reset the previous actor's attack penalty
function clickCard(state, ref) {
    const mode = state.target.mode ?? (TAKES_TARGETS.includes(state.action.targetType) ? "targetCharacters" : null);
    if (!mode) return {};
    return mode === "activeActor" ? pickActor(state, ref) : toggleTarget(state, ref);
}

function selectAction({ action, target }, { selected, targetType, selectedType }) {
    const clearsTargets = targetType === "self" || (action.targetType === "aoe" && targetType === "single");
    return {
        action: { ...action, selected, selectedType, targetType },
        target: { ...target, mode: null, selectedTargetCharacters: clearsTargets ? [] : target.selectedTargetCharacters },
    };
}

const toggled = (current, mode) => (current === mode ? null : mode);

export const createTargetingSlice = (set) => ({
    toggleTargetActiveActor: () => set(({ target }) => ({
        action: NO_ACTION,
        target: { mode: toggled(target.mode, "activeActor"), activeActor: null, selectedTargetCharacters: [] },
    })),
    toggleTargetCharacters: () => set(({ target }) => ({ target: { ...target, mode: toggled(target.mode, "targetCharacters") } })),
    selectTarget: (side, id, sourceID) => set(state => clickCard(state, { side, id, sourceID })),
    dropTargets: (ids) => set(({ target }) => ({
        target: { ...target, selectedTargetCharacters: target.selectedTargetCharacters.filter(t => !ids.includes(t.id)) },
    })),
    setSelectedAction: (selected, targetType, selectedType = "") =>
        set(state => selectAction(state, { selected, targetType, selectedType })),
    setChoosingAction: (choosing) => set(({ action }) => ({ action: { ...action, choosing } })),
    resetTargetMode: () => set(({ target }) => ({ target: { ...target, mode: null }, error: "" })),
});
