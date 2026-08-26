import { resolveActionHelper } from "../modules/resolveActionHelper/resolveActionHelper.js";
import { actionModules } from "../modules/actions/actionModules/actionModules.js";
import Action from "../models/actionModel.js";
import { getCritSpecEffect } from "../data/critSpecDefs.js";
import { injectGrants, injectStrikeRider, injectStrikeAugments, hydrateFeatureAction } from "../modules/classFeatures/classFeatureResolution.js";
import { featureActions } from "../modules/classFeatures/featureActions/featureActions.js";
import { actorHasFeatureAction } from "../data/classFeatures.js";
import { applyVersatileDamageType } from "../modules/actions/versatileDamage.js";
import { GRIP_ONE_HAND, GRIP_TWO_HANDS } from "../modules/actions/traitModules/traitModules.js";
import { MAX_RANGE_INCREMENTS } from "../modules/resolveActionHelper/formatAction.js";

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

        //Validate action: actionData must be a known global key or a DB ObjectId (fetched server-side)
        //This prevents clients from injecting arbitrary action objects that could cause unbounded computation
        const { actionData, actionType } = action;
        let resolvedAction = action;
        //Name recorded on any condition this action applies; global actions are addressed by name already
        let resolvedActionName = typeof actionData === "string" ? actionData : null;
        if (actionType === "global_action") {
            if (typeof actionData !== "string") {
                return res.status(400).json({ message: "Unknown global action" });
            }
            const globalModule = actionModules[actionData];
            if (globalModule) {
                //Bravado actions grant a resource (e.g. panache) on success - inject if actor/action qualify.
                //If unchanged, keep the string actionData so formatAction resolves it via actionModules.
                const granted = injectGrants(globalModule, actionData, activeActor);
                if (granted !== globalModule) resolvedAction = { ...action, actionData: granted };
            } else if (featureActions[actionData]) {
                //Feature/style action (Rage, Dirty Trick, ...): only usable if the actor's class grants it
                if (!actorHasFeatureAction(activeActor.classOption, actionData)) {
                    return res.status(403).json({ message: "Action not available to this character" });
                }
                //Fill $config tokens (e.g. Rage's damage/temp HP) then inject panache for bravado styles
                const hydrated = hydrateFeatureAction(featureActions[actionData], activeActor.classOption);
                resolvedAction = { ...action, actionData: injectGrants(hydrated, actionData, activeActor) };
            } else {
                return res.status(400).json({ message: "Unknown global action" });
            }
        } else if (actionType === "weapon" || actionType === "spell") {
            if (!actionData || typeof actionData !== "object" || typeof actionData._id !== "string") {
                return res.status(400).json({ message: "Invalid action data" });
            }
            //Refetch from DB to prevent client-supplied action payloads from reaching the resolver
            const dbAction = await Action.findOne({ _id: actionData._id, playerID: req.userID }).lean();
            if (!dbAction) return res.status(404).json({ message: "Action not found" });
            resolvedActionName = dbAction.name;

            //If the player has crit spec enabled for this weapon group, inject the effect into criticalSuccess
            const critSpecEffect = critSpecGroup && typeof critSpecGroup === "string"
                ? getCritSpecEffect(critSpecGroup, dbAction)
                : null;
            const actionDataWithCritSpec = critSpecEffect
                ? {
                    ...dbAction,
                    outcomes: {
                        ...dbAction.outcomes,
                        criticalSuccess: {
                            ...dbAction.outcomes?.criticalSuccess,
                            effects: [...(dbAction.outcomes?.criticalSuccess?.effects ?? []), critSpecEffect],
                        },
                    },
                }
                : dbAction;

            //Versatile damage-type choice first (so any precision rider inherits the chosen type),
            //then the strike rider, then grants. injectGrants is a no-op for weapons but kept for generality.
            const withVersatile = applyVersatileDamageType(actionDataWithCritSpec, versatileDamageType);
            //jousting buys its extra die with 10 feet of movement, which only the attacker can vouch for
            const withMovement = movedBeforeStrike === true ? { ...withVersatile, movedBeforeStrike: true } : withVersatile;
            //Grip this Strike is made with; an unrecognised value is left off so the weapon's own falls through
            const withGrip = grip === GRIP_ONE_HAND || grip === GRIP_TWO_HANDS ? { ...withMovement, grip } : withMovement;
            //Range increment the shot is taken at; formatAction clamps it, this only keeps a non-number out
            const withRange = Number.isFinite(rangeIncrement)
                ? { ...withGrip, rangeIncrement: Math.max(1, Math.min(MAX_RANGE_INCREMENTS, Math.trunc(rangeIncrement))) }
                : withGrip;
            const withRider = injectStrikeRider(withRange, activeActor, strikeRider);
            //Always-on Strike augments from the actor's conditions + feature autoRiders (Rage, Sneak Attack, ...)
            const withAugments = injectStrikeAugments(withRider, activeActor, targetCharacters);
            const finalActionData = injectGrants(withAugments, dbAction.name, activeActor);
            //Rank the caster chose; heightening clamps it to the spell's own rank and to 10
            const safeCastRank = Number.isFinite(castRank) ? Math.trunc(castRank) : undefined;
            resolvedAction = { ...action, actionData: finalActionData, castRank: safeCastRank };
        } else {
            return res.status(400).json({ message: "Unknown action type" });
        }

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
            { round: safeRound, actionName: resolvedActionName },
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
                The degree each target's roll came to. The log has carried it as prose since there was
                a log, and the plan recorder needs it as a field: a replay pins a recorded fight to the
                degrees it rolled, and nothing else the response carries says what they were. Empty in
                choose mode, where nothing has been rolled yet and the picking is still to come.
            */
            outcomeByTarget,
            ...(pendingOutcomes && { pendingOutcomes }),
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to resolve action" });
    }
};
