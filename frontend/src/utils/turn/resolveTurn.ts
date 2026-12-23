import { useBattleStore } from "../../store/battleStore";
import { commitTurn } from "./commitTurn";
import { planTurn, type TurnChoices } from "./planTurn";
import { requestTurn } from "./requestTurn";
import type { BattleStore } from "../../store/battle/battleState";

async function run(battle: BattleStore, choices: TurnChoices): Promise<string | null> {
    const { plan, refusal } = await planTurn(battle, choices);
    if (!plan) return refusal;
    try {
        const { data, failure } = await requestTurn(plan);
        if (!data) return failure;
        commitTurn(battle, plan, data);
        return null;
    } catch (err) {
        console.error("Turn resolution failed:", err);
        return "An unexpected error occurred while resolving the action";
    }
}

export async function resolveTurn(choices: TurnChoices = {}) {
    const battle = useBattleStore.getState();
    battle.setError("");
    const problem = await run(battle, choices);
    if (problem) battle.setError(problem);
}
