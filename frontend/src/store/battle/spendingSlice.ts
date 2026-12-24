import { canAfford, refillPool, spendResource } from "../../utils/resources";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { GetBattle, SpendingActions } from "./battleState";

const actionsLeft = (char: Combatant) => char.actionsRemaining.filter(Boolean).length;

function spend(actions: boolean[], cost: number) {
    const next = [...actions];
    for (let i = 0; i < cost; i++) {
        const last = next.lastIndexOf(true);
        if (last !== -1) next[last] = false;
    }
    return next;
}

//Stops at the last combatant: ending the round ticks durations, which must not happen while an action resolves
export function moveOnWhenSpent(get: GetBattle) {
    const { initiative: { order, turnIndex }, settings, pendingAction, pendingNichePrompts } = get();
    if (settings.autoActions || pendingAction || pendingNichePrompts.length > 0 || turnIndex + 1 >= order.length) return;
    const current = order[turnIndex];
    const char = get().getCharByRef(current);
    if (!current || !char || actionsLeft(char) > 0) return;
    get().endTurn(current.id);
    get().setCurrentTurn(turnIndex + 1);
}

export const createSpendingSlice = (get: GetBattle): SpendingActions => ({
    canSpendActions: (ref, cost) => {
        const char = get().getCharByRef(ref);
        return !!char && actionsLeft(char) >= cost;
    },

    spendActions: (ref, cost) => {
        get().updateCharacterInList(ref.side, ref.id, c => ({ ...c, actionsRemaining: spend(c.actionsRemaining, cost) }));
        const { order, turnIndex } = get().initiative;
        if (order[turnIndex]?.id === ref.id) moveOnWhenSpent(get);
    },

    canAffordCast: (ref, cost) => {
        const char = get().getCharByRef(ref);
        return !cost || !char || canAfford(char.resources, cost);
    },

    spendCast: (ref, cost) => {
        if (!ref || !cost) return;
        get().updateCharacterInList(ref.side, ref.id, c => ({ ...c, resources: spendResource(c.resources, cost) }));
    },

    refillResources: (side, id) => get().updateCharacterInList(side, id, c => ({ ...c, resources: refillPool(c.resources) })),
});
