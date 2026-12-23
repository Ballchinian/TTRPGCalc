import { applyEffectsToChar as engineApplyEffects, commitResolved } from "../../../../backend/modules/encounter/commit.ts";
import { useBattleStore } from "../../store/battleStore";
import { queueCritSpecPrompts } from "./critSpecPrompts";
import type { Outcome } from "../../../../backend/data/outcomeDefs.ts";
import type { ActionEffect } from "../../../../backend/types/action.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type {
    OutcomeChoice, PendingAction, PendingTarget, ResolvedAction, TurnContext,
} from "../../store/battle/battleState";

const HIT_OUTCOMES = new Set<Outcome>(["success", "criticalSuccess"]);

export const applyEffectsToChar = (
    char: Combatant, effects: ActionEffect[], actionContext: TurnContext, ignoreHP = false, opponentId: string | null = null,
) =>
    engineApplyEffects(char, effects, actionContext, { ignoreHP, opponentId });

function spendRidersOnHit(effects: ActionEffect[], outcome: Outcome, { actorSide, actorId }: TurnContext) {
    if (!HIT_OUTCOMES.has(outcome)) return;
    const spent = effects.flatMap(e => (e.type === "damage" && e._spends ? [e._spends] : []));
    if (spent.length === 0) return;
    useBattleStore.getState().updateCharacterInList(actorSide, actorId, c => ({
        ...c, spentRiders: [...new Set([...(c.spentRiders ?? []), ...spent])],
    }));
}

function finishPendingAction({ consume }: PendingAction) {
    const { updateCharacterInList, clearPendingAction } = useBattleStore.getState();
    if (consume?.slug) {
        updateCharacterInList(consume.side, consume.id, c => ({
            ...c, effects: (c.effects ?? []).filter(e => e.slug !== consume.slug),
        }));
    }
    clearPendingAction();
}

function applyResolvedTargets(pendingAction: ResolvedAction) {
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

function applyOutcomeEffects(effects: ActionEffect[], target: PendingTarget, { actionContext, ignoreHP }: OutcomeChoice) {
    const { updateCharacterInList } = useBattleStore.getState();
    const { actorSide, actorId } = actionContext;
    const onActor = effects.filter(e => e.target === "activeActor");
    const onTarget = effects.filter(e => e.target !== "activeActor");
    updateCharacterInList(target.side, target.id, c => applyEffectsToChar(c, onTarget, actionContext, ignoreHP, actorId));
    if (onActor.length > 0) {
        updateCharacterInList(actorSide, actorId, c => applyEffectsToChar(c, onActor, actionContext, ignoreHP, target.id));
    }
}

function logChosenOutcome(targetId: string, outcome: Outcome) {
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
            ...(parts && parts.length > 0 && { bodyParts: [{ type: "text" as const, text: prefix }, ...parts] }),
        };
    });
    setLog({ ...log, lines });
}

function promptForChosenCrits(
    { critSpecGroup, critSpecWeaponDice, actionContext }: OutcomeChoice, chosenOutcomes: OutcomeChoice["chosenOutcomes"],
) {
    queueCritSpecPrompts({
        group: critSpecGroup,
        crittedIds: Object.keys(chosenOutcomes).filter(id => chosenOutcomes[id] === "criticalSuccess"),
        diceMode: "choose",
        actor: useBattleStore.getState().getCharByRef({ side: actionContext.actorSide, id: actionContext.actorId }),
        weaponDice: critSpecWeaponDice,
        actionContext,
    });
}

function applyChosenOutcome(pendingAction: OutcomeChoice, outcome: Outcome | null, targetId: string | null) {
    const target = pendingAction.perTarget.find(t => t.id === targetId);
    if (!target) return;
    const effects = outcome ? target.resolvedOutcomes[outcome] : undefined;
    if (!outcome || !effects) {
        console.warn("applyPendingAction: unknown outcome", outcome);
        return;
    }

    applyOutcomeEffects(effects, target, pendingAction);
    spendRidersOnHit(effects, outcome, pendingAction.actionContext);
    logChosenOutcome(target.id, outcome);

    const perTarget = pendingAction.perTarget.filter(t => t.id !== targetId);
    const chosenOutcomes = { ...pendingAction.chosenOutcomes, [target.id]: outcome };
    if (perTarget.length > 0) {
        useBattleStore.getState().setPendingAction({ ...pendingAction, perTarget, chosenOutcomes });
        return;
    }
    finishPendingAction(pendingAction);
    promptForChosenCrits(pendingAction, chosenOutcomes);
}

export function applyPendingAction(outcome: Outcome | null = null, targetId: string | null = null) {
    const { pendingAction } = useBattleStore.getState();
    if (!pendingAction) return;
    if (pendingAction.mode === "auto") applyResolvedTargets(pendingAction);
    else applyChosenOutcome(pendingAction, outcome, targetId);
}
