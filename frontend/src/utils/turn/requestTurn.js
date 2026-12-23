import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { readBattleSession } from "../battleSession";

function typedInBonuses(actor, targets) {
    const session = readBattleSession();
    return {
        offensiveBonuses: session?.[actor.sourceID]?.offensiveBonuses ?? {},
        characterDefensiveBonuses: Object.fromEntries(
            targets.map(t => [t.sourceID, session?.[t.sourceID]?.defensiveBonuses ?? {}]),
        ),
    };
}

function requestBody({ actor, targets, action, choices, critSpec, diceMode, round }) {
    return {
        activeActor: actor,
        targetCharacters: targets,
        action,
        diceMode,
        ...typedInBonuses(actor, targets),
        critSpecGroup: critSpec.group,
        strikeRider: choices.strikeRider ?? null,
        versatileDamageType: choices.versatileDamageType ?? null,
        movedBeforeStrike: choices.movedBeforeStrike ?? false,
        grip: choices.grip ?? null,
        rangeIncrement: choices.rangeIncrement ?? null,
        round,
        ...(choices.castRank != null && { castRank: choices.castRank }),
    };
}

export async function requestTurn(plan) {
    const res = await apiFetch(`${BACKEND_BASE_URL}/battles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody(plan)),
    });
    if (!res) return { failure: "Session expired. Please refresh the page." };
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return { failure: err.error || "Failed to resolve action" };
    }
    const data = await res.json();
    const complete = data?.updatedActiveActor && Array.isArray(data?.updatedTargetCharacters);
    return complete ? { data } : { failure: "Invalid response from server" };
}
