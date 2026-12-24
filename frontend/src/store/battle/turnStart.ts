import { beginTurn } from "../../../../backend/modules/encounter/turn.ts";
import { combatantsOf, partiesFrom } from "./combatants";
import type { BattleState, Initiative } from "./battleState";

type Board = Pick<BattleState, "parties" | "round" | "settings">;

export function begunTurn({ parties, round, settings }: Board, actorId: string | undefined): BattleState["parties"] {
    if (!actorId) return parties;
    return partiesFrom(beginTurn({ combatants: combatantsOf(parties), round, actorId, settings }), parties.heroes.length);
}

export function withTurn(
    state: Board & Pick<BattleState, "target">, { order, turnIndex }: Initiative,
): Pick<BattleState, "initiative" | "target" | "parties"> {
    const current = order[turnIndex];
    const activeActor = current
        ? { side: current.side, id: current.id, sourceID: current.sourceID }
        : state.target.activeActor;
    return {
        initiative: { order, turnIndex },
        target: { ...state.target, activeActor },
        parties: begunTurn(state, activeActor?.id),
    };
}
