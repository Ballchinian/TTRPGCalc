import { applyEffectsToChar as engineApplyEffects, commitResolved } from "../../../../backend/modules/encounter/commit.ts";
import { useBattleStore } from "../../store/battleStore";
import { queueCritSpecPrompts } from "./critSpecPrompts";

const HIT_OUTCOMES = new Set(["success", "criticalSuccess"]);

export const applyEffectsToChar = (char, effects, actionContext, ignoreHP = false, opponentId = null) =>
    engineApplyEffects(char, effects, actionContext, { ignoreHP, opponentId });

function spendRidersOnHit(effects, outcome, { actorSide, actorId }) {
    if (!HIT_OUTCOMES.has(outcome)) return;
    const spent = effects.map(e => e._spends).filter(Boolean);
    if (spent.length === 0) return;
    useBattleStore.getState().updateCharacterInList(actorSide, actorId, c => ({
        ...c, spentRiders: [...new Set([...(c.spentRiders ?? []), ...spent])],
    }));
}

function finishPendingAction({ consume }) {
    const { updateCharacterInList, clearPendingAction } = useBattleStore.getState();
    if (consume?.slug) {
        updateCharacterInList(consume.side, consume.id, c => ({
            ...c, effects: (c.effects ?? []).filter(e => e.slug !== consume.slug),
        }));
    }
    clearPendingAction();
}

function applyResolvedTargets(pendingAction) {
    const { updateCharacterInList } = useBattleStore.getState();
    pendingAction.updatedTargets.forEach(updated => {
        updateCharacterInList(updated.side, updated.id, c => ({
            ...commitResolved(c, updated, pendingAction.actionContext),
            stats: pendingAction.ignoreHP
                ? { ...updated.stats, currentHealth: c.stats.currentHealth }
                : updated.stats,
            actionsRemaining: c.actionsRemaining,
        }));
    });
    finishPendingAction(pendingAction);
}

function applyOutcomeEffects(effects, target, { actionContext, ignoreHP }) {
    const { updateCharacterInList } = useBattleStore.getState();
    const { actorSide, actorId } = actionContext;
    const onActor = effects.filter(e => e.target === "activeActor");
    const onTarget = effects.filter(e => e.target !== "activeActor");
    updateCharacterInList(target.side, target.id, c => applyEffectsToChar(c, onTarget, actionContext, ignoreHP, actorId));
    if (onActor.length > 0) {
        updateCharacterInList(actorSide, actorId, c => applyEffectsToChar(c, onActor, actionContext, ignoreHP, target.id));
    }
}

function logChosenOutcome(targetId, outcome) {
    const { log, setLog } = useBattleStore.getState();
    const lines = (log.lines || []).map(line => {
        if (!line.isChoosePending || line.targetId !== targetId) return line;
        const chosen = line.outcomes?.find(o => o.applyKey === outcome);
        const prefix = `(${chosen?.label ?? outcome}). `;
        const parts = chosen?.summaryParts;
        return {
            ...line,
            isChoosePending: false,
            body: `${prefix}${chosen?.summary ?? "-"}`,
            ...(parts?.length > 0 && { bodyParts: [{ type: "text", text: prefix }, ...parts] }),
        };
    });
    setLog({ ...log, lines });
}

function promptForChosenCrits({ critSpecGroup, critSpecWeaponDice, actionContext }, chosenOutcomes) {
    queueCritSpecPrompts({
        group: critSpecGroup,
        crittedIds: Object.keys(chosenOutcomes).filter(id => chosenOutcomes[id] === "criticalSuccess"),
        diceMode: "choose",
        actor: useBattleStore.getState().getCharByRef({ side: actionContext.actorSide, id: actionContext.actorId }),
        weaponDice: critSpecWeaponDice,
        actionContext,
    });
}

function applyChosenOutcome(pendingAction, outcome, targetId) {
    const target = pendingAction.perTarget.find(t => t.id === targetId);
    if (!target) return;
    const effects = target.resolvedOutcomes?.[outcome];
    if (!effects) {
        console.warn("applyPendingAction: unknown outcome", outcome);
        return;
    }

    applyOutcomeEffects(effects, target, pendingAction);
    spendRidersOnHit(effects, outcome, pendingAction.actionContext);
    logChosenOutcome(targetId, outcome);

    const perTarget = pendingAction.perTarget.filter(t => t.id !== targetId);
    const chosenOutcomes = { ...pendingAction.chosenOutcomes, [targetId]: outcome };
    if (perTarget.length > 0) {
        useBattleStore.getState().setPendingAction({ ...pendingAction, perTarget, chosenOutcomes });
        return;
    }
    finishPendingAction(pendingAction);
    promptForChosenCrits(pendingAction, chosenOutcomes);
}

export function applyPendingAction(outcome = null, targetId = null) {
    const { pendingAction } = useBattleStore.getState();
    if (!pendingAction) return;
    if (pendingAction.mode === "auto") applyResolvedTargets(pendingAction);
    else applyChosenOutcome(pendingAction, outcome, targetId);
}
