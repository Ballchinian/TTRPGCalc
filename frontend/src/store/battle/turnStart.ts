import { beginTurn, startTurn } from "../../../../backend/modules/encounter/turn.ts";
import { combatantsOf, partiesFrom } from "./combatants";
import type { BattleState, Initiative } from "./battleState";

type Board = Pick<BattleState, "parties" | "round" | "settings">;

export function begunTurn({ parties, round, settings }: Board, actorId: string | undefined): BattleState["parties"] {
    if (!actorId) return parties;
    return partiesFrom(beginTurn({ combatants: combatantsOf(parties), round, actorId, settings }), parties.heroes.length);
}

export function expiringOn({ parties, round, settings }: Board, actorId: string | undefined): BattleState["expiringConditions"] {
    if (!actorId) return [];
    return startTurn({ combatants: combatantsOf(parties), round, actorId, settings }).expiring;
}

export function withTurn(
    state: Board & Pick<BattleState, "target">, { order, turnIndex }: Initiative,
): Pick<BattleState, "initiative" | "target" | "parties" | "expiringConditions"> {
    const current = order[turnIndex];
    const activeActor = current
        ? { side: current.side, id: current.id, sourceID: current.sourceID }
        : state.target.activeActor;
    const parties = begunTurn(state, activeActor?.id);
    return {
        initiative: { order, turnIndex },
        target: { ...state.target, activeActor },
        parties,
        expiringConditions: expiringOn({ ...state, parties }, activeActor?.id),
    };
}
