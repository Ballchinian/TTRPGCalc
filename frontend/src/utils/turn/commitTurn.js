import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";
import { applyPendingAction } from "./applyPendingAction";
import { queueCritSpecPrompts } from "./critSpecPrompts";

function spendCosts({ settings, spendActions, spendCast }, actorRef, { actionCost, spellCost }) {
    if (!settings.autoActions) spendActions(actorRef, actionCost);
    if (spellCost) spendCast(actorRef, spellCost);
}

//The server answers with the actor as it was sent, so what was spent since is kept from the live one
function mergeActor(live, updated, settings, spentTrait) {
    return {
        ...live,
        ...updated,
        stats: settings.ignoreHP ? { ...updated.stats, currentHealth: live.stats.currentHealth } : updated.stats,
        actionsRemaining: live.actionsRemaining,
        mapAttacks: settings.autoMAP ? updated.mapAttacks : live.mapAttacks,
        ...(spentTrait && {
            spentRiders: [...new Set([...(updated.spentRiders ?? live.spentRiders ?? []), spentTrait])],
        }),
    };
}

const obviousActionEnds = (actor) => (actor.effects ?? [])
    .filter(e => e.endsOnObviousAction)
    .map(e => e.source?.instanceId)
    .filter(Boolean);

const wasCrit = (stats) =>
    [stats?.rollOutcome?.outcomeKey, stats?.rollOutcome?.avgOutcomeKey].includes("criticalSuccess");

function queueOutcomes({ settings, setPendingAction }, plan, data) {
    const { actor, targets, critSpec, choices } = plan;
    const actionContext = {
        actorName: actor.name, actorId: actor.id, actorSide: actor.side, actionName: plan.actionName, round: plan.round,
    };
    const consume = choices.consume?.slug ? { side: actor.side, id: actor.id, slug: choices.consume.slug } : null;
    const pending = { actionContext, consume, ignoreHP: settings.ignoreHP };

    if (data.pendingOutcomes) {
        setPendingAction({
            ...pending, mode: "choose", perTarget: data.pendingOutcomes, chosenOutcomes: {},
            critSpecGroup: critSpec.group, critSpecWeaponDice: critSpec.weaponDice,
        });
        return;
    }
    setPendingAction({ ...pending, mode: "auto", updatedTargets: data.updatedTargetCharacters });
    applyPendingAction();
    queueCritSpecPrompts({
        group: critSpec.group, weaponDice: critSpec.weaponDice, diceMode: plan.diceMode, actor, actionContext,
        crittedIds: targets.map(t => t.id).filter(id => wasCrit(data.actionStats?.[id])),
    });
}

export function commitTurn(battle, plan, data) {
    useRewindStore.getState().capture(`${plan.actor.name}: ${plan.actionName}`);
    const actorRef = useBattleStore.getState().target.activeActor ?? battle.target.activeActor;
    const updated = data.updatedActiveActor;

    spendCosts(battle, actorRef, plan);
    battle.updateCharacterInList(updated.side, updated.id, live => mergeActor(live, updated, battle.settings, plan.spentTrait));
    battle.takeObviousAction(actorRef, obviousActionEnds(plan.actor));
    queueOutcomes(battle, plan, data);
    battle.setLog(data.log || {});
}
