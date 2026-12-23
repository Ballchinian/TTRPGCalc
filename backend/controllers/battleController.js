import { resolveActionHelper } from "../modules/resolveActionHelper/resolveActionHelper.js";
import Action from "../models/actionModel.js";
import { globalAction } from "../modules/encounter/catalog.js";
import { prepareAction } from "../modules/encounter/prepare.js";

const BONUS_MAX = 200;

//Recursively sanitizes bonus objects of any depth, clamping all leaf numbers to ±BONUS_MAX
//Handles both flat { bonusType: number } and nested { statName: { bonusType: number } } shapes
function sanitizeBonuses(raw) {
    if (!raw || typeof raw !== "object") return {};
    const result = {};
    for (const [k, v] of Object.entries(raw)) {
        if (typeof v === "number" && Number.isFinite(v)) {
            result[k] = Math.max(-BONUS_MAX, Math.min(BONUS_MAX, v));
        } else if (v && typeof v === "object" && !Array.isArray(v)) {
            const nested = sanitizeBonuses(v);
            if (Object.keys(nested).length) result[k] = nested;
        }
    }
    return result;
}

export const resolveAction = async (req, res) => {
    try {
        const { activeActor, targetCharacters, action, diceMode, offensiveBonuses, characterDefensiveBonuses, critSpecGroup, strikeRider, versatileDamageType, movedBeforeStrike, grip, rangeIncrement, round, castRank } = req.body;

        if (!activeActor || !action || !Array.isArray(targetCharacters)) {
            return res.status(400).json({ message: "Missing required fields: activeActor, action, targetCharacters" });
        }
        if (targetCharacters.length > 20) {
            return res.status(400).json({ message: "Too many targets" });
        }

        /*
            Only the action's name or id is trusted. The action itself is read back from the registry or
            the database, so a client cannot hand the resolver an action of its own making.
        */
        const { actionData, actionType } = action;
        let module;
        let actionName;
        if (actionType === "global_action") {
            module = typeof actionData === "string" ? globalAction(actionData) : null;
            if (!module) return res.status(400).json({ message: "Unknown global action" });
            actionName = actionData;
        } else if (actionType === "weapon" || actionType === "spell") {
            if (!actionData || typeof actionData !== "object" || typeof actionData._id !== "string") {
                return res.status(400).json({ message: "Invalid action data" });
            }
            module = await Action.findOne({ _id: actionData._id, playerID: req.userID }).lean();
            if (!module) return res.status(404).json({ message: "Action not found" });
            actionName = module.name;
        } else {
            return res.status(400).json({ message: "Unknown action type" });
        }

        const resolvedAction = prepareAction({
            action: { type: actionType, name: actionName },
            answers: {
                critSpecGroup: typeof critSpecGroup === "string" ? critSpecGroup : null,
                strikeRider: strikeRider?.optionId,
                versatileDamageType, movedBeforeStrike, grip, rangeIncrement, castRank,
            },
            module, actor: activeActor, targets: targetCharacters,
        });
        if (!resolvedAction) return res.status(403).json({ message: "Action not available to this character" });

        const safeOffensiveBonuses = sanitizeBonuses(offensiveBonuses);
        const safeDefensiveBonuses = characterDefensiveBonuses && typeof characterDefensiveBonuses === "object" && !Array.isArray(characterDefensiveBonuses)
            ? Object.fromEntries(Object.entries(characterDefensiveBonuses).map(([k, v]) => [k, sanitizeBonuses(v)]))
            : {};

        //Save stat snapshots before resolution mutates them
        const activeActorStats = structuredClone(activeActor.stats);
        const targetStats = targetCharacters.map(char => structuredClone(char.stats));

        //Round is client state and only used to stamp condition provenance; clamped so a bad value can't be stored
        const safeRound = Number.isFinite(round) ? Math.max(1, Math.min(999, Math.trunc(round))) : null;

        const { updatedActiveActor, updatedTargetCharacters, log, pendingOutcomes, actionStats, outcomeByTarget } = resolveActionHelper(
            activeActor, targetCharacters, resolvedAction, diceMode, safeOffensiveBonuses, safeDefensiveBonuses,
            { round: safeRound, actionName },
        );

        //Restore base stats: currentHealth and tempHP persist (Rage etc. may have changed temp HP),
        //strip _breakdown so client doesn't see stale bonuses
        updatedActiveActor.stats = { ...activeActorStats, currentHealth: updatedActiveActor.stats.currentHealth, tempHP: updatedActiveActor.stats.tempHP ?? activeActorStats.tempHP };
        delete updatedActiveActor._breakdown;
        updatedTargetCharacters.forEach((updated, i) => {
            updated.stats = { ...targetStats[i], currentHealth: updated.stats.currentHealth, tempHP: updated.stats.tempHP ?? targetStats[i].tempHP };
            delete updated._breakdown;
        });

        return res.json({
            updatedActiveActor,
            updatedTargetCharacters,
            log,
            actionStats,
            /*
                The degree each target's roll came to, which the plan recorder needs as a field: a
                replay pins a recorded fight to the degrees it rolled, and nothing else in the response
                carries them except as prose in the log. Empty in choose mode, where nothing has been
                rolled yet and the picking is still to come.
            */
            outcomeByTarget,
            ...(pendingOutcomes && { pendingOutcomes }),
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to resolve action" });
    }
};
