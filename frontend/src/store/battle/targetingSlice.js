import { startTurn as engineStartTurn } from "../../../../backend/modules/encounter/turn.js";
import { readBattleSession } from "../../utils/battleSession";
import { combatantsOf } from "./combatants";

const memberOf = (parties, { side, id }) => (side === "hero" ? parties.heroes : parties.foes).find(c => c.id === id);

//MAP and once-per-turn riders reset, and so do the conditions that last for the current turn
function leaveTurn(parties, previous) {
    const key = previous?.side === "hero" ? "heroes" : "foes";
    const reset = previous
        ? { ...parties, [key]: parties[key].map(c => c.id === previous.id ? { ...c, mapAttacks: 0, spentRiders: [] } : c) }
        : parties;
    const clearCurrent = char => ({
        ...char,
        effects: (char.effects || []).filter(e => e.duration?.type !== "currentTurn"),
    });
    return { heroes: reset.heroes.map(clearCurrent), foes: reset.foes.map(clearCurrent) };
}

function pickActor(state, ref) {
    const selectedChar = memberOf(state.parties, ref);
    const previous = state.target.activeActor;
    const parties = previous?.id === ref.id ? state.parties : leaveTurn(state.parties, previous);
    //startTurn reports what has run out and removes none of it: a person dismisses each one
    const { expiring } = engineStartTurn({
        combatants: combatantsOf(parties),
        round: state.round,
        actorId: ref.id,
        settings: state.settings,
    });
    return {
        parties,
        target: { ...state.target, activeActor: selectedChar || ref, mode: null },
        expiringConditions: expiring,
    };
}

function toggleTarget(state, ref) {
    const { selectedTargetCharacters: picked, mode } = state.target;
    const isRef = (c) => c.side === ref.side && c.id === ref.id;
    if (picked.some(isRef)) {
        return { target: { ...state.target, selectedTargetCharacters: picked.filter(c => !isRef(c)) } };
    }
    const single = state.action.targetType === "single";
    const added = memberOf(state.parties, ref) || ref;
    return {
        target: {
            ...state.target,
            selectedTargetCharacters: single ? [added] : [...picked, added],
            mode: single ? null : mode,
        },
    };
}

export const createTargetingSlice = (set, get) => ({
    toggleTargetActiveActor: () => set(state => ({
        //MAP is left alone: it resets when another actor takes a turn, not on reselecting this one
        action: { selected: "", selectedType: "", targetType: "", choosing: false },
        target: {
            mode: state.target.mode === "activeActor" ? null : "activeActor",
            activeActor: null,
            selectedTargetCharacters: [],
        },
    })),

    toggleTargetCharacters: () => set(state => ({
        target: {
            ...state.target,
            mode: state.target.mode === "targetCharacters" ? null : "targetCharacters",
        },
    })),

    //Handles clicks on character cards for both activeActor and target selection modes
    selectTarget: (side, id, sourceID) => set(state => {
        const { mode } = state.target;
        const { targetType } = state.action;
        /*
            With no mode set a card click still picks targets, as long as the selected action
            takes them: that is the path walked several times a turn. Choosing the active actor
            stays behind its button, so a stray click on a card cannot move the turn and reset
            the previous actor's MAP.
        */
        const effectiveMode = mode
            ?? ((targetType === "single" || targetType === "aoe") ? "targetCharacters" : null);
        if (!effectiveMode) return {};

        const ref = { side, id, sourceID };
        return effectiveMode === "activeActor" ? pickActor(state, ref) : toggleTarget(state, ref);
    }),

    //Drops targets an action never reached, e.g. the ones a concealment flat check missed
    dropTargets: (ids) => set(state => ({
        target: {
            ...state.target,
            selectedTargetCharacters: state.target.selectedTargetCharacters.filter(t => !ids.includes(t.id)),
        },
    })),

    //selectedType is "weapon", "spell" or "global_action"
    setSelectedAction: (selected, targetType, selectedType = "") => set(state => {
        const prevTargetType = state.action.targetType;
        //Self targets the actor, and one target cannot hold what an area had picked
        const clearTargets =
            targetType === "self" ||
            (prevTargetType === "aoe" && targetType === "single");
        return {
            action: { ...state.action, selected, selectedType, targetType },
            target: {
                ...state.target,
                mode: null,
                selectedTargetCharacters: clearTargets ? [] : state.target.selectedTargetCharacters,
            },
        };
    }),

    setChoosingAction: (choosing) => set(state => ({ action: { ...state.action, choosing } })),

    //Clears error and exits target mode, called just before resolving a turn
    resetTargetMode: () => set(state => ({ target: { ...state.target, mode: null }, error: "" })),

    getLocalActionNames: () => {
        const { target, parties } = get();
        const activeActor = target.activeActor
            ? (target.activeActor.side === "hero" ? parties.heroes : parties.foes)
                .find(c => c.id === target.activeActor.id)
            : null;
        const actorSession = readBattleSession()?.[activeActor?.sourceID];
        return {
            selectedWeapons: Array.isArray(actorSession?.selectedWeapons) ? actorSession.selectedWeapons : [],
            selectedSpells:  Array.isArray(actorSession?.selectedSpells)  ? actorSession.selectedSpells  : [],
        };
    },
});
