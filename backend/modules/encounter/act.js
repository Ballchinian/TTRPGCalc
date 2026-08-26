/*
    Taking one line: from a plan line to hit points moving.

    This is the join between the three pieces that already exist. The plan says what to do and to whom,
    `resolveActionHelper` works out what happens, and `commit.js` decides what of it lands. What was
    missing is the assembly in between, which lived in `battleController` and was reachable only over
    HTTP with a database behind it.

    The action payload is built exactly as the controller builds it, in the same order, because the
    order matters: the versatile damage type is chosen before the rider so a precision rider inherits
    it, augments come after the rider, and grants come last. A loop that assembled these differently
    would resolve a different action from the one the simulator resolves, and nobody would see it.

    A pinned line resolves in choose mode and is applied at its pinned degree. That is the only place
    plan mode uses choose, and it is what makes a conditional question askable: "frightened 3 landed
    here, now what does the rest of the fight look like" is a pinned line followed by rolled ones.
*/

import { resolveActionHelper } from "../resolveActionHelper/resolveActionHelper.js";
import { getCritSpecEffect } from "../../data/critSpecDefs.js";
import {
    injectGrants, injectStrikeRider, injectStrikeAugments, hydrateFeatureAction,
} from "../classFeatures/classFeatureResolution.js";
import { applyVersatileDamageType } from "../actions/versatileDamage.js";
import { GRIP_ONE_HAND, GRIP_TWO_HANDS } from "../actions/traitModules/traitModules.js";
import { MAX_RANGE_INCREMENTS } from "../resolveActionHelper/formatAction.js";
import { actorHasFeatureAction } from "../../data/classFeatures.js";
import { commitResolved, applyEffectsToChar } from "./commit.js";
import { spendActions, syncOffGuard } from "./turn.js";
import { actionCostOf, eligibleStrikeRider, traitSpendKey } from "./legality.js";
import { idFactory, runPrefix } from "./ids.js";
import { spendResource, castCost } from "../../utility/resources.js";

/*
    The weapon or spell the line names, with every confirm-time answer folded in. Mirrors
    battleController's assembly step for step.
*/
function buildWeaponPayload({ module, actor, targets, answers }) {
    const critSpecEffect = answers.critSpecGroup ? getCritSpecEffect(answers.critSpecGroup, module) : null;
    const withCritSpec = critSpecEffect
        ? {
            ...module,
            outcomes: {
                ...module.outcomes,
                criticalSuccess: {
                    ...module.outcomes?.criticalSuccess,
                    effects: [...(module.outcomes?.criticalSuccess?.effects ?? []), critSpecEffect],
                },
            },
        }
        : module;

    const withVersatile = applyVersatileDamageType(withCritSpec, answers.versatileDamageType);
    const withMovement = answers.movedBeforeStrike === true ? { ...withVersatile, movedBeforeStrike: true } : withVersatile;
    const withGrip = (answers.grip === GRIP_ONE_HAND || answers.grip === GRIP_TWO_HANDS)
        ? { ...withMovement, grip: answers.grip }
        : withMovement;
    const withRange = Number.isFinite(answers.rangeIncrement)
        ? { ...withGrip, rangeIncrement: Math.max(1, Math.min(MAX_RANGE_INCREMENTS, Math.trunc(answers.rangeIncrement))) }
        : withGrip;
    //injectStrikeRider takes the request body's shape, and a line stores the id
    const rider = answers.strikeRider ? { optionId: answers.strikeRider } : null;
    const withRider = injectStrikeRider(withRange, actor, rider);
    const withAugments = injectStrikeAugments(withRider, actor, targets);
    return injectGrants(withAugments, module.name, actor);
}

function buildPayload({ line, module, actor, targets }) {
    const answers = line.answers ?? {};
    const { type } = line.action;

    if (type === "weapon") {
        return { actionData: buildWeaponPayload({ module, actor, targets, answers }), actionType: type };
    }
    if (type === "spell") {
        const withGrants = injectGrants(module, module.name, actor);
        const castRank = Number.isFinite(answers.castRank) ? Math.trunc(answers.castRank) : undefined;
        return { actionData: withGrants, actionType: type, castRank };
    }
    //A feature action is hydrated from the actor's own config; a global one is the module as it stands
    if (module._feature) {
        if (!actorHasFeatureAction(actor.classOption, line.action.name)) return null;
        const hydrated = hydrateFeatureAction(module, actor.classOption);
        return { actionData: injectGrants(hydrated, line.action.name, actor), actionType: "global_action" };
    }
    const granted = injectGrants(module, line.action.name, actor);
    //Unchanged means the resolver can address it by name, which is what actionModules expects
    return { actionData: granted === module ? line.action.name : granted, actionType: "global_action" };
}

//What the line spends on the actor beyond the action itself
function spendFor({ actor, line, module, riderOption }) {
    let updated = actor;

    if (line.action.type === "spell") {
        const cost = castCost(module, line.answers?.castRank);
        if (cost) updated = { ...updated, resources: spendResource(updated.resources, cost) };
    }

    /*
        A once-per-turn trait is recorded in the same per-turn ledger the rider ids use, so one flourish
        a turn is enforced by the same list the simulator enforces it with.
    */
    if (riderOption?.oncePerTurnTrait) {
        const key = traitSpendKey(riderOption.oncePerTurnTrait);
        updated = { ...updated, spentRiders: [...new Set([...(updated.spentRiders ?? []), key])] };
    }

    /*
        A Finisher's panache is spent on commit rather than on selection, so a line refused after being
        picked never costs the resource. Nothing here can refuse after this point, but the rule is the
        simulator's and the two have to agree.
    */
    if (riderOption?.consumesCondition) {
        updated = syncOffGuard({
            ...updated,
            effects: (updated.effects ?? []).filter(e => e.slug !== riderOption.consumesCondition),
        });
    }

    return updated;
}

/*
    Resolves one line and folds the result back into the combatants.

    Returns the new combatant list and what happened, which is what the run record is built from. The
    caller owns the state; nothing here mutates anything it was handed.
*/
export function takeAction({ state, actor, line, module, targets, runIndex = 0, actionIndex = 0, pin = null }) {
    const payload = buildPayload({ line, module, actor, targets });
    if (!payload) return { combatants: state.combatants, events: [], took: false };

    const newId = idFactory(runPrefix({ runIndex, round: state.round, actorId: actor.id, actionIndex }));
    /*
        A pin is a premise rather than a random variable, so it resolves in choose mode and is applied
        at the degree the author named. Everything else rolls.

        The caller may pin in place of the line, which is what a replay does: there the degree comes
        from the fight being replayed rather than from the plan. It is a degree per target as well as
        a bare one, because two creatures caught by one spell do not have to roll the same save, and a
        map is expected to cover every target it is handed: one it misses has nothing applied to it.
    */
    const pinnedTo = pin ?? line.pin ?? null;
    const pinned = !!pinnedTo;
    const degreeFor = (targetId) => (typeof pinnedTo === "string" ? pinnedTo : pinnedTo?.[targetId] ?? null);
    const diceMode = pinned ? "choose" : "luck";

    const bonuses = line.bonuses ?? {};
    const defensiveBySource = Object.fromEntries(targets.map(t => [t.sourceID, bonuses.defensive?.[t.sourceID] ?? {}]));

    const result = resolveActionHelper(
        actor, targets, payload, diceMode,
        bonuses.offensive ?? {}, defensiveBySource,
        { lite: true, round: state.round, actionName: line.action.name, rng: state.rng, newId },
    );

    const context = {
        actorId: actor.id, actorName: actor.name, actorSide: actor.side,
        round: state.round, actionName: line.action.name, newId,
    };

    const byId = new Map(state.combatants.map(c => [c.id, c]));
    //What everyone was already carrying, so what this action adds can be told apart from what it found
    const held = new Map(state.combatants.map(c => [
        c.id, new Set((c.effects ?? []).map(e => e.source?.instanceId).filter(Boolean)),
    ]));
    //What hit points actually lost, which saturates at the target's remaining health
    const damage = {};
    /*
        What the action actually put out, which does not. `rawDamageByTarget` is kept uncapped by the
        resolver for exactly this, and the difference matters: a fight that ends in a kill caps every
        attacker's total at the target's starting hit points, so two builds that overkill by different
        amounts report the same damage. Capped damage answers "who did the killing", raw answers "how
        hard does this build hit", and the readout wants both.
    */
    const rawDamage = { ...(result.rawDamageByTarget ?? {}) };

    if (pinned) {
        /*
            Choose mode resolves nothing on its own: it hands back what each degree would do, and the
            pinned one is applied here. An outcome can name the actor rather than the target (Feint's
            critical failure, a Trip that puts the tripper down), so the two are split.
        */
        for (const perTarget of result.pendingOutcomes ?? []) {
            const effects = perTarget.resolvedOutcomes?.[degreeFor(perTarget.id)] ?? [];
            const onActor = effects.filter(e => e.target === "activeActor");
            const onTarget = effects.filter(e => e.target !== "activeActor");
            const before = byId.get(perTarget.id);
            if (before) {
                const after = applyEffectsToChar(before, onTarget, context, { opponentId: actor.id });
                damage[perTarget.id] = (before.stats.currentHealth ?? 0) - (after.stats.currentHealth ?? 0);
                //Choose mode applies nothing itself, so the resolver has no raw total to report
                rawDamage[perTarget.id] ??= onTarget
                    .filter(e => e.type === "damage")
                    .reduce((sum, e) => sum + (e.resolvedValue ?? 0), 0);
                byId.set(perTarget.id, after);
            }
            if (onActor.length) {
                byId.set(actor.id, applyEffectsToChar(byId.get(actor.id) ?? actor, onActor, context, { opponentId: perTarget.id }));
            }
        }
        byId.set(actor.id, { ...byId.get(actor.id), mapAttacks: result.updatedActiveActor.mapAttacks });
    } else {
        for (const updated of result.updatedTargetCharacters) {
            const before = byId.get(updated.id);
            if (!before) continue;
            damage[updated.id] = (before.stats.currentHealth ?? 0) - (updated.stats.currentHealth ?? 0);
            byId.set(updated.id, commitResolved(before, updated, context));
        }
        byId.set(actor.id, commitResolved(byId.get(actor.id) ?? actor, result.updatedActiveActor, context));
    }

    //The rider that was actually taken, for what it spends
    const riderOption = line.answers?.strikeRider && line.action.type === "weapon"
        ? eligibleStrikeRider(actor, module)?.options?.find(o => o.id === line.answers.strikeRider) ?? null
        : null;

    const spent = spendFor({ actor: byId.get(actor.id), line, module, riderOption });
    /*
        Conditions bought on the promise of doing nothing obvious end here, using the instances the
        actor held before this action, so the action that applies one is not also the one that ends it.
    */
    const heldBefore = (actor.effects ?? []).filter(e => e.endsOnObviousAction).map(e => e.source?.instanceId).filter(Boolean);
    const withoutHidden = heldBefore.length
        ? syncOffGuard({ ...spent, effects: (spent.effects ?? []).filter(e => !heldBefore.includes(e.source?.instanceId)) })
        : spent;
    byId.set(actor.id, withoutHidden);

    const cost = actionCostOf({ riderOption, weapon: line.action.type === "weapon" ? module : null, module: line.action.type === "weapon" ? null : module });
    const afterSpend = spendActions({ combatants: [...byId.values()], actorId: actor.id, cost });

    /*
        What this action put on someone, counted where it happened rather than read off the fight's
        final state. A frightened that landed in round 1 and stepped down by round 3 is still a
        frightened that landed, and "did that prone actually land, or did this fight get lucky" is one
        of the four questions the mode exists to answer.
    */
    const landed = afterSpend.combatants.flatMap(c => (c.effects ?? [])
        .filter(e => e.source?.instanceId && !held.get(c.id)?.has(e.source.instanceId))
        .map(e => ({
            slug: e.slug,
            value: e.value ?? null,
            on: c.id,
            instanceId: e.source.instanceId,
            //The source knows better than the actor does when a condition fed another one
            appliedBy: e.source.appliedBy?.id ?? actor.id,
            appliedByAction: e.source.appliedByAction ?? line.action.name,
        })));

    return {
        combatants: afterSpend.combatants,
        took: true,
        events: [{
            lineId: line.id, actorId: actor.id, actionName: line.action.name, round: state.round,
            cost, damage, rawDamage, pinned, landed,
            //A pin is the degree by definition, so the two paths report the same field
            outcomes: pinned
                ? Object.fromEntries(targets.map(t => [t.id, degreeFor(t.id)]).filter(([, degree]) => degree))
                : (result.outcomeByTarget ?? {}),        }],
    };
}
