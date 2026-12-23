import { combatantsOf } from "./combatants";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { DiceMode } from "../../data/diceModes";
import type { BattleState, GetBattle, Initiative, InitiativeActions, InitiativeEntry, SetBattle } from "./battleState";

//PF2e: a foe tied with a PC acts first, and players settle ties on the same side themselves
const sideOrder = (entry: InitiativeEntry) => (entry.side === "foe" ? 0 : 1);
const rollD20 = () => Math.floor(Math.random() * 20) + 1;

export function initiativeEntry({ side, id, sourceID, name, stats }: Combatant, roll: number | null = null): InitiativeEntry {
    const perception = stats?.perception ?? 0;
    return { side, id, sourceID, name, perception, roll, total: perception + (roll ?? 0) };
}

function withTurn(state: BattleState, { order, turnIndex }: Initiative): Pick<BattleState, "initiative" | "target"> {
    const current = order[turnIndex];
    const activeActor = current
        ? { side: current.side, id: current.id, sourceID: current.sourceID }
        : state.target.activeActor;
    return { initiative: { order, turnIndex }, target: { ...state.target, activeActor } };
}

function rolledOrder(combatants: Combatant[], mode: DiceMode) {
    return combatants
        .map(c => initiativeEntry(c, mode === "luck" ? rollD20() : null))
        .sort((a, b) => (b.total - a.total) || sideOrder(a) - sideOrder(b));
}

function reordered({ order, turnIndex }: Initiative, from: number, to: number): Initiative {
    const next = [...order];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    const currentId = order[turnIndex]?.id;
    return { order: next, turnIndex: Math.max(0, next.findIndex(e => e.id === currentId)) };
}

function advance(set: SetBattle, get: GetBattle) {
    const { order, turnIndex } = get().initiative;
    if (order.length === 0) return;
    const endsRound = turnIndex + 1 >= order.length;
    const current = order[turnIndex];
    if (current) get().endTurn(current.id);
    const turnChecks = get().persistCheckResults;
    if (endsRound) get().endRound();
    set(state => ({
        ...withTurn(state, { order: state.initiative.order, turnIndex: endsRound ? 0 : turnIndex + 1 }),
        ...(endsRound && { persistCheckResults: [...turnChecks, ...state.persistCheckResults] }),
    }));
}

export const createInitiativeSlice = (set: SetBattle, get: GetBattle): InitiativeActions => ({
    rollInitiative: (mode) => set(state => {
        const everyone = combatantsOf(state.parties);
        return everyone.length ? withTurn(state, { order: rolledOrder(everyone, mode), turnIndex: 0 }) : {};
    }),

    setInitiativeOrder: (order) => set(state => withTurn(state, { order, turnIndex: 0 })),

    reorderInitiative: (from, to) => set(({ initiative }) => {
        const inOrder = (index: number) => index >= 0 && index < initiative.order.length;
        return inOrder(from) && inOrder(to) ? { initiative: reordered(initiative, from, to) } : {};
    }),

    clearInitiative: () => set({ initiative: { order: [], turnIndex: 0 } }),

    setCurrentTurn: (turnIndex) => set(state => {
        const { order } = state.initiative;
        return order[turnIndex] ? withTurn(state, { order, turnIndex }) : {};
    }),

    nextTurn: () => advance(set, get),
});
