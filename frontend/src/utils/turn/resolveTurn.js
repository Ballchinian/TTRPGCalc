import { useBattleStore } from "../../store/battleStore";
import { commitTurn } from "./commitTurn";
import { planTurn } from "./planTurn";
import { requestTurn } from "./requestTurn";

async function run(battle, choices) {
    const { plan, refusal } = await planTurn(battle, choices);
    if (refusal) return refusal;
    try {
        const { data, failure } = await requestTurn(plan);
        if (failure) return failure;
        commitTurn(battle, plan, data);
        return null;
    } catch (err) {
        console.error("Turn resolution failed:", err);
        return "An unexpected error occurred while resolving the action";
    }
}

export async function resolveTurn(choices = {}) {
    const battle = useBattleStore.getState();
    battle.setError("");
    const problem = await run(battle, choices);
    if (problem) battle.setError(problem);
}
