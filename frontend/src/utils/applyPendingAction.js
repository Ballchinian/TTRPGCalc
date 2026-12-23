import { useBattleStore } from '../store/battleStore';
import { useRewindStore } from '../store/rewindStore';
import {
    applyEffectsToChar as engineApplyEffects, commitResolved,
} from '../../../backend/modules/encounter/commit.js';
import { queueCritSpecPrompts } from './critSpecPrompts';

//The outcomes that count as landing a Strike, mirroring the resolver's own list
const HIT_OUTCOMES = new Set(["success", "criticalSuccess"]);

/*
    Once-per-turn riders (the ranger's precision edge) are retired by the Strike that lands. Luck
    and avg resolve an outcome server-side and come back with spentRiders already set; choose picks
    its outcome here, so a committed hit retires them on this side instead.
*/
function spendRidersOnHit(effects, applyKey, actionContext) {
    if (!HIT_OUTCOMES.has(applyKey)) return;
    const spent = [...new Set((effects ?? []).map(e => e._spends).filter(Boolean))];
    if (spent.length === 0) return;
    const { updateCharacterInList } = useBattleStore.getState();
    updateCharacterInList(actionContext.actorSide, actionContext.actorId, c => ({
        ...c, spentRiders: [...new Set([...(c.spentRiders ?? []), ...spent])],
    }));
}

//Spends a deferred resource (e.g. panache via a Finisher) on commit by removing it from the actor.
//Deferring to commit means cancelling a choose-mode outcome pick never wastes the resource.
function applyConsumeOnCommit(consume) {
    if (!consume?.slug) return;
    const { updateCharacterInList } = useBattleStore.getState();
    updateCharacterInList(consume.side, consume.id, c => ({
        ...c, effects: (c.effects ?? []).filter(e => e.slug !== consume.slug),
    }));
}

//Applies the current pendingAction to the characters.
//applyKey: outcome key string for choose mode, null for auto modes (luck/avg)
//targetId: specific target to resolve in choose mode, each target picks independently
export function applyPendingAction(applyKey = null, targetId = null) {
    const { pendingAction, updateCharacterInList, clearPendingAction, setPendingAction, log, setLog } = useBattleStore.getState();

    if (!pendingAction) return;

    const { mode, actionContext } = pendingAction;
    const captureRewindPoint = () =>
        useRewindStore.getState().capture(`${actionContext.actorName}: ${actionContext.actionName}`);

    if (mode === "auto") {
        captureRewindPoint();

        //Luck/avg: backend already resolved everything, apply updated targets directly
        //Also hydrate endOfNextTurn conditions, backend doesn't know actorId or round
        pendingAction.updatedTargets.forEach(updated => {
            updateCharacterInList(updated.side, updated.id, c => ({
                //The engine hydrates the turn-relative durations and resyncs the off-guard ledger
                ...commitResolved(c, updated, actionContext),
                stats: pendingAction.ignoreHP
                    ? { ...updated.stats, currentHealth: c.stats.currentHealth }
                    : updated.stats,
                actionsRemaining: c.actionsRemaining,
            }));
        });

        applyConsumeOnCommit(pendingAction.consume);
        clearPendingAction();

    } else {
        //Choose mode: apply pre-resolved effects for the chosen outcome to a specific target
        const target = pendingAction.perTarget.find(t => t.id === targetId);
        if (!target) return;

        const effects = target.resolvedOutcomes?.[applyKey];
        if (!effects) {
            console.warn("applyPendingAction: unknown applyKey", applyKey);
            return;
        }

        //Rewind point for the whole action, taken on the first target to commit rather than the last:
        //choose mode resolves one target at a time, and stepping back has to undo all of them.
        if (Object.keys(pendingAction.chosenOutcomes ?? {}).length === 0) captureRewindPoint();

        /*
            An outcome can name the actor rather than the target (Feint's critical failure, a Trip
            that puts the tripper on the floor), so the two are split and each side is resolved
            against the other: a one-sided condition needs to know who it faces.
        */
        const onActor = effects.filter(e => e.target === "activeActor");
        const onTarget = effects.filter(e => e.target !== "activeActor");
        updateCharacterInList(target.side, target.id, c => applyEffectsToChar(c, onTarget, actionContext, pendingAction.ignoreHP, actionContext.actorId));
        if (onActor.length > 0) {
            updateCharacterInList(actionContext.actorSide, actionContext.actorId, c =>
                applyEffectsToChar(c, onActor, actionContext, pendingAction.ignoreHP, target.id));
        }
        spendRidersOnHit(effects, applyKey, actionContext);

        //Update that target's log line to show the chosen outcome
        const updatedLines = (log.lines || []).map(line => {
            if (!line.isChoosePending || line.targetId !== targetId) return line;
            const chosen = line.outcomes?.find(o => o.applyKey === applyKey);
            const resolvedLabel = chosen?.label ?? applyKey;
            const resolvedPrefix = `(${resolvedLabel}). `;
            const resolvedParts = chosen?.summaryParts;
            return {
                ...line,
                isChoosePending: false,
                body: `${resolvedPrefix}${chosen?.summary ?? "-"}`,
                ...(resolvedParts?.length > 0 && { bodyParts: [{ type: "text", text: resolvedPrefix }, ...resolvedParts] }),
            };
        });
        setLog({ ...log, lines: updatedLines });

        const remaining = pendingAction.perTarget.filter(t => t.id !== targetId);
        const updatedChosenOutcomes = { ...pendingAction.chosenOutcomes, [targetId]: applyKey };

        if (remaining.length > 0) {
            //Other targets still need choices, so the pending action stays
            setPendingAction({ ...pendingAction, perTarget: remaining, chosenOutcomes: updatedChosenOutcomes });
            return;
        }

        applyConsumeOnCommit(pendingAction.consume);
        clearPendingAction();

        //Queue crit spec prompts (saves, axe adjacent damage) for targets the user marked criticalSuccess
        if (pendingAction.critSpecGroup) {
            const crittedIds = Object.entries(updatedChosenOutcomes)
                .filter(([, key]) => key === "criticalSuccess")
                .map(([id]) => id);
            const { parties } = useBattleStore.getState();
            const actor = [...parties.heroes, ...parties.foes].find(c => c.id === actionContext.actorId) ?? null;
            queueCritSpecPrompts({
                group: pendingAction.critSpecGroup,
                crittedIds,
                diceMode: "choose",
                actor,
                weaponDice: pendingAction.critSpecWeaponDice,
                actionContext,
            });
        }
    }
}

/*
    Kept under this name and signature because critSpecPrompts and the tests call it that way. The
    rules themselves are the engine's.
*/
export const applyEffectsToChar = (char, effects, actionContext, ignoreHP = false, opponentId = null) =>
    engineApplyEffects(char, effects, actionContext, { ignoreHP, opponentId });
