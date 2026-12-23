import type { RequestHandler } from "express";
import Action from "../models/actionModel.ts";
import { globalAction, type CatalogAction } from "../modules/encounter/catalog.ts";
import { prepareAction, type Answers } from "../modules/encounter/prepare.ts";
import { resolveActionHelper } from "../modules/resolveActionHelper/resolveActionHelper.ts";
import { sanitizeBonuses, sanitizeBonusesByCharacter } from "../utility/sanitizeBonuses.ts";
import type { Combatant } from "../types/combatant.ts";
import type { DiceMode } from "../types/resolution.ts";
import type { CombatStats } from "../types/stats.ts";

const MAX_TARGETS = 20;
const MAX_ROUND = 999;

interface RequestedAction {
    actionType?: unknown;
    actionData?: unknown;
}

interface ResolveBody extends Omit<Answers, "strikeRider"> {
    activeActor?: Combatant;
    targetCharacters?: Combatant[];
    action?: RequestedAction;
    diceMode: DiceMode;
    strikeRider?: { optionId?: string } | null;
    offensiveBonuses?: unknown;
    characterDefensiveBonuses?: unknown;
    round?: unknown;
}

type FoundAction =
    | { module: CatalogAction; type: string; name: string }
    | { status: number; message: string };

/*
    Only the action's name or id is trusted. The action itself is read back from the registry or the
    database, so a client cannot hand the resolver an action of its own making.
*/
async function findAction({ actionType, actionData }: RequestedAction, playerID: string): Promise<FoundAction> {
    if (actionType === "global_action") {
        const module = typeof actionData === "string" ? globalAction(actionData) : null;
        return module ? { module, type: actionType, name: String(actionData) } : { status: 400, message: "Unknown global action" };
    }
    if (actionType !== "weapon" && actionType !== "spell") return { status: 400, message: "Unknown action type" };

    const id = actionData && typeof actionData === "object" && "_id" in actionData ? actionData._id : null;
    if (typeof id !== "string") return { status: 400, message: "Invalid action data" };
    const module = await Action.findOne({ _id: id, playerID }).lean();
    return module ? { module, type: actionType, name: module.name } : { status: 404, message: "Action not found" };
}

//Hit points move for good, while the bonuses the action was resolved under do not
function withBaseStats({ _breakdown, ...resolved }: Combatant, base: CombatStats): Combatant {
    const { currentHealth, tempHP } = resolved.stats;
    return { ...resolved, stats: { ...base, currentHealth, tempHP: tempHP ?? base.tempHP } };
}

//Only stamped on conditions, and held to a range so a bad value cannot be stored
const safeRound = (round: unknown) =>
    (typeof round === "number" && Number.isFinite(round) ? Math.max(1, Math.min(MAX_ROUND, Math.trunc(round))) : null);

export const resolveAction: RequestHandler<unknown, unknown, ResolveBody> = async (req, res) => {
    try {
        const {
            activeActor, targetCharacters, action, diceMode, offensiveBonuses, characterDefensiveBonuses, critSpecGroup, strikeRider,
            versatileDamageType, movedBeforeStrike, grip, rangeIncrement, round, castRank,
        } = req.body;
        if (!activeActor || !action || !Array.isArray(targetCharacters)) {
            return res.status(400).json({ message: "Missing required fields: activeActor, action, targetCharacters" });
        }
        if (targetCharacters.length > MAX_TARGETS) return res.status(400).json({ message: "Too many targets" });

        const found = await findAction(action, req.userID);
        if ("status" in found) return res.status(found.status).json({ message: found.message });

        const prepared = prepareAction({
            action: { type: found.type, name: found.name },
            answers: {
                critSpecGroup: typeof critSpecGroup === "string" ? critSpecGroup : null,
                strikeRider: strikeRider?.optionId,
                versatileDamageType, movedBeforeStrike, grip, rangeIncrement, castRank,
            },
            module: found.module, actor: activeActor, targets: targetCharacters,
        });
        if (!prepared) return res.status(403).json({ message: "Action not available to this character" });

        const actorStats = structuredClone(activeActor.stats);
        const targetStats = targetCharacters.map(char => structuredClone(char.stats));
        const { updatedActiveActor, updatedTargetCharacters, log, pendingOutcomes, actionStats } = resolveActionHelper(
            activeActor, targetCharacters, prepared, diceMode,
            sanitizeBonuses(offensiveBonuses), sanitizeBonusesByCharacter(characterDefensiveBonuses),
            { round: safeRound(round), actionName: found.name },
        );

        return res.json({
            updatedActiveActor: withBaseStats(updatedActiveActor, actorStats),
            updatedTargetCharacters: updatedTargetCharacters.map((char, i) => withBaseStats(char, targetStats[i] ?? char.stats)),
            log,
            actionStats,
            ...(pendingOutcomes && { pendingOutcomes }),
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to resolve action" });
    }
};
