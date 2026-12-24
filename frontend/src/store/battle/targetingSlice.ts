import { startTurn } from "../../../../backend/modules/encounter/turn.ts";
import { combatantsOf, memberOf, partyOf } from "./combatants";
import { begunTurn } from "./turnStart";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type {
    BattleState, CharacterRef, Parties, SetBattle, TargetingActions, TargetMode, TargetType,
} from "./battleState";

const NO_ACTION: BattleState["action"] = { selected: "", selectedType: "", targetType: "", choosing: false };
const TAKES_TARGETS: TargetType[] = ["single", "aoe"];

const withoutThisTurnsEffects = (char: Combatant): Combatant => ({
    ...char,
    effects: (char.effects || []).filter(e => e.duration?.type !== "currentTurn"),
});

function leaveTurn(parties: Parties, previous: CharacterRef | null): Parties {
    const reset = (char: Combatant) => (char.id === previous?.id ? { ...char, mapAttacks: 0, spentRiders: [] } : char);
    const left = previous ? { ...parties, [partyOf(previous.side)]: parties[partyOf(previous.side)].map(reset) } : parties;
    return { heroes: left.heroes.map(withoutThisTurnsEffects), foes: left.foes.map(withoutThisTurnsEffects) };
}

//In an initiative order, a creature picked early is reacting, and its turn is still to come
function isItsTurn({ initiative: { order, turnIndex } }: BattleState, { id }: CharacterRef) {
    return order[turnIndex]?.id === id || !order.some(entry => entry.id === id);
}

function pickActor(state: BattleState, ref: CharacterRef): Partial<BattleState> {
    const previous = state.target.activeActor;
    const left = previous?.id === ref.id ? state.parties : leaveTurn(state.parties, previous);
    const parties = isItsTurn(state, ref) ? begunTurn({ ...state, parties: left }, ref.id) : left;
    const { expiring } = startTurn({
        combatants: combatantsOf(parties),
        round: state.round,
        actorId: ref.id,
        settings: state.settings,
    });
    return {
        parties,
        target: { ...state.target, activeActor: memberOf(parties, ref) || ref, mode: null },
        expiringConditions: expiring,
    };
}

function toggleTarget({ parties, target, action }: BattleState, ref: CharacterRef): Partial<BattleState> {
    const picked = target.selectedTargetCharacters;
    const isRef = (c: CharacterRef) => c.side === ref.side && c.id === ref.id;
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
function clickCard(state: BattleState, ref: CharacterRef): Partial<BattleState> {
    const mode = state.target.mode ?? (TAKES_TARGETS.includes(state.action.targetType) ? "targetCharacters" : null);
    if (!mode) return {};
    return mode === "activeActor" ? pickActor(state, ref) : toggleTarget(state, ref);
}

function selectAction(
    { action, target }: BattleState,
    { selected, targetType, selectedType }: Pick<BattleState["action"], "selected" | "targetType" | "selectedType">,
): Partial<BattleState> {
    const clearsTargets = targetType === "self" || (action.targetType === "aoe" && targetType === "single");
    return {
        action: { ...action, selected, selectedType, targetType },
        target: { ...target, mode: null, selectedTargetCharacters: clearsTargets ? [] : target.selectedTargetCharacters },
    };
}

const toggled = (current: TargetMode | null, mode: TargetMode) => (current === mode ? null : mode);

export const createTargetingSlice = (set: SetBattle): TargetingActions => ({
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
