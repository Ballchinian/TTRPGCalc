import {
    endRound as engineEndRound, endTurn as engineEndTurn, takeObviousAction as engineTakeObviousAction,
} from "../../../../backend/modules/encounter/turn.ts";
import { combatantsOf, partiesFrom } from "./combatants";
import { withTurn } from "./turnStart";
import type { BattleState, GetBattle, SetBattle, TurnActions } from "./battleState";

function endTurn({ parties, round, settings }: BattleState, actorId: string): Partial<BattleState> {
    const { combatants, flatChecks } = engineEndTurn({ combatants: combatantsOf(parties), round, actorId, settings });
    return { parties: partiesFrom(combatants, parties.heroes.length), persistCheckResults: flatChecks };
}

function endRound({ parties, round: current, settings, initiative, target }: BattleState): Partial<BattleState> {
    const { combatants, round, flatChecks } = engineEndRound({ combatants: combatantsOf(parties), round: current, settings });
    return {
        round,
        log: {},
        error: "",
        pendingAction: null,
        persistCheckResults: flatChecks,
        ...withTurn(
            { parties: partiesFrom(combatants, parties.heroes.length), round, settings, target },
            { order: initiative.order, turnIndex: 0 },
        ),
    };
}

export const createTurnSlice = (set: SetBattle, get: GetBattle): TurnActions => ({
    endTurn: (id) => set(state => endTurn(state, id)),
    endRound: () => set(endRound),
    clearPersistChecks: () => set({ persistCheckResults: [] }),

    //instanceIds are read before the action, so the action that applies such a condition does not also end it
    takeObviousAction: ({ side, id }, instanceIds) => {
        if (!instanceIds?.length) return;
        const { combatants } = engineTakeObviousAction({ combatants: combatantsOf(get().parties), actorId: id, instanceIds });
        const updated = combatants.find(c => c.id === id);
        if (updated) get().updateCharacterInList(side, id, () => updated);
    },
});
