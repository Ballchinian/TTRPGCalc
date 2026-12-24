import { commitResolved } from "../../../../backend/modules/encounter/commit.ts";
import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";
import { applyPendingAction } from "./applyPendingAction";
import { queueCritSpecPrompts } from "./critSpecPrompts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { BattleSettings, BattleStore, CharacterRef, TurnContext } from "../../store/battle/battleState";
import type { TurnPlan } from "./planTurn";
import type { TargetRoll, TurnResult } from "./requestTurn";

function spendCosts({ settings, spendActions, spendCast }: BattleStore, actorRef: CharacterRef, { actionCost, spellCost }: TurnPlan) {
    if (!settings.autoActions) spendActions(actorRef, actionCost);
    if (spellCost) spendCast(actorRef, spellCost);
}

const contextOf = ({ actor, actionName, round }: TurnPlan): TurnContext =>
    ({ actorName: actor.name, actorId: actor.id, actorSide: actor.side, actionName, round });

//The server answers with the actor as it was sent, so what was spent since is kept from the live one
function mergeActor(live: Combatant, updated: Combatant, settings: BattleSettings, plan: TurnPlan): Combatant {
    const { spentTrait } = plan;
    const committed = commitResolved(live, updated, contextOf(plan));
    return {
        ...committed,
        stats: settings.ignoreHP ? { ...committed.stats, currentHealth: live.stats.currentHealth } : committed.stats,
        actionsRemaining: live.actionsRemaining,
        mapAttacks: settings.autoMAP ? updated.mapAttacks : live.mapAttacks,
        ...(spentTrait && {
            spentRiders: [...new Set([...(updated.spentRiders ?? live.spentRiders ?? []), spentTrait])],
        }),
    };
}

const obviousActionEnds = (actor: Combatant) => (actor.effects ?? [])
    .filter(e => e.endsOnObviousAction)
    .map(e => e.source?.instanceId)
    .filter(id => id != null);

const wasCrit = (stats: TargetRoll | undefined) =>
    [stats?.rollOutcome?.outcomeKey, stats?.rollOutcome?.avgOutcomeKey].includes("criticalSuccess");

function queueOutcomes({ settings, setPendingAction }: BattleStore, plan: TurnPlan, data: TurnResult) {
    const { actor, targets, critSpec, choices } = plan;
    const actionContext = contextOf(plan);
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

export function commitTurn(battle: BattleStore, plan: TurnPlan, data: TurnResult) {
    useRewindStore.getState().capture(`${plan.actor.name}: ${plan.actionName}`);
    const actorRef = useBattleStore.getState().target.activeActor ?? plan.actor;
    const updated = data.updatedActiveActor;

    battle.updateCharacterInList(updated.side, updated.id, live => mergeActor(live, updated, battle.settings, plan));
    battle.takeObviousAction(actorRef, obviousActionEnds(plan.actor));
    queueOutcomes(battle, plan, data);
    //Spending the last action ends the turn, so everything the action did has to be in place first
    spendCosts(battle, actorRef, plan);
    battle.setLog(data.log || {});
}
