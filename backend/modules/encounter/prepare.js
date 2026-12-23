/*
    From the action someone picked to the payload the resolver takes. The live simulator, the plan loop
    and the worth comparison all build it here, so none of them can resolve a different action.

    The order of a Strike's steps matters: the versatile damage type is chosen before the rider so a
    precision rider inherits it, augments come after the rider, and grants come last.
*/

import { getCritSpecEffect } from "../../data/critSpecDefs.js";
import {
    injectGrants, injectStrikeRider, injectStrikeAugments, hydrateFeatureAction,
} from "../classFeatures/classFeatureResolution.js";
import { applyVersatileDamageType } from "../actions/versatileDamage.js";
import { GRIP_ONE_HAND, GRIP_TWO_HANDS } from "../actions/traitModules/traitModules.js";
import { MAX_RANGE_INCREMENTS } from "../resolveActionHelper/formatAction.js";
import { actorHasFeatureAction } from "../../data/classFeatures.js";

function withCritSpec(module, group) {
    const effect = group ? getCritSpecEffect(group, module) : null;
    if (!effect) return module;
    const crit = module.outcomes?.criticalSuccess;
    return {
        ...module,
        outcomes: { ...module.outcomes, criticalSuccess: { ...crit, effects: [...(crit?.effects ?? []), effect] } },
    };
}

function prepareStrike({ module, actor, targets, answers }) {
    const withVersatile = applyVersatileDamageType(withCritSpec(module, answers.critSpecGroup), answers.versatileDamageType);
    const withMovement = answers.movedBeforeStrike === true ? { ...withVersatile, movedBeforeStrike: true } : withVersatile;
    const withGrip = (answers.grip === GRIP_ONE_HAND || answers.grip === GRIP_TWO_HANDS)
        ? { ...withMovement, grip: answers.grip }
        : withMovement;
    const withRange = Number.isFinite(answers.rangeIncrement)
        ? { ...withGrip, rangeIncrement: Math.max(1, Math.min(MAX_RANGE_INCREMENTS, Math.trunc(answers.rangeIncrement))) }
        : withGrip;
    const rider = answers.strikeRider ? { optionId: answers.strikeRider } : null;
    const withRider = injectStrikeRider(withRange, actor, rider);
    const withAugments = injectStrikeAugments(withRider, actor, targets);
    return injectGrants(withAugments, module.name, actor);
}

//Null when the action is a class feature this actor's class does not grant
export function prepareAction({ action, answers, module, actor, targets }) {
    const given = answers ?? {};
    const { type, name } = action;

    if (type === "weapon") {
        return { actionData: prepareStrike({ module, actor, targets, answers: given }), actionType: type };
    }
    if (type === "spell") {
        const castRank = Number.isFinite(given.castRank) ? Math.trunc(given.castRank) : undefined;
        return { actionData: injectGrants(module, module.name, actor), actionType: type, castRank };
    }
    if (module._feature) {
        if (!actorHasFeatureAction(actor.classOption, name)) return null;
        const hydrated = hydrateFeatureAction(module, actor.classOption);
        return { actionData: injectGrants(hydrated, name, actor), actionType: "global_action" };
    }
    const granted = injectGrants(module, name, actor);
    //Unchanged means the resolver can address it by name, which is what actionModules expects
    return { actionData: granted === module ? name : granted, actionType: "global_action" };
}
