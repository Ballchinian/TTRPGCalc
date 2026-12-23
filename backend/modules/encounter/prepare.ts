/*
    From the action someone picked to the payload the resolver takes. The live simulator
    and the worth comparison both build it here, so neither can resolve a different action.

    The order of a Strike's steps matters: the versatile damage type is chosen before the rider so a
    precision rider inherits it, augments come after the rider, and grants come last.
*/

import { getCritSpecEffect } from "../../data/critSpecDefs.ts";
import {
    injectGrants, injectStrikeRider, injectStrikeAugments, hydrateFeatureAction,
} from "../classFeatures/classFeatureResolution.ts";
import { applyVersatileDamageType } from "../actions/versatileDamage.ts";
import { GRIP_ONE_HAND, GRIP_TWO_HANDS } from "../actions/traitModules/traitModules.ts";
import { MAX_RANGE_INCREMENTS } from "../resolveActionHelper/formatAction.ts";
import { actorHasFeatureAction } from "../../data/classFeatures.ts";
import type { ActionModule, PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { ResolvableAction } from "../../types/resolution.ts";
import type { CatalogAction } from "./catalog.ts";

//What the player was asked about this one use of the action
export interface Answers {
    critSpecGroup?: string | null;
    strikeRider?: string | null;
    versatileDamageType?: string | null;
    movedBeforeStrike?: boolean;
    grip?: string | null;
    rangeIncrement?: number | null;
    castRank?: number | null;
}

interface Preparing {
    action: { type: string; name: string };
    answers?: Answers | null;
    module: CatalogAction;
    actor: Combatant;
    targets: Combatant[];
}

const wholeNumber = (value: number | null | undefined) =>
    (value != null && Number.isFinite(value) ? Math.trunc(value) : undefined);

function withCritSpec(module: ActionModule, group: string | null | undefined): ActionModule {
    const effect = group ? getCritSpecEffect(group, module) : null;
    if (!effect) return module;
    const crit = module.outcomes?.criticalSuccess;
    return {
        ...module,
        outcomes: { ...module.outcomes, criticalSuccess: { ...crit, effects: [...(crit?.effects ?? []), effect] } },
    };
}

function prepareStrike(
    { module, actor, targets, answers }: { module: ActionModule; actor: Combatant; targets: Combatant[]; answers: Answers },
): PreparedAction {
    const withVersatile: PreparedAction = applyVersatileDamageType(withCritSpec(module, answers.critSpecGroup), answers.versatileDamageType);
    const withMovement = answers.movedBeforeStrike === true ? { ...withVersatile, movedBeforeStrike: true } : withVersatile;
    const withGrip = (answers.grip === GRIP_ONE_HAND || answers.grip === GRIP_TWO_HANDS)
        ? { ...withMovement, grip: answers.grip }
        : withMovement;
    const increment = wholeNumber(answers.rangeIncrement);
    const withRange = increment !== undefined
        ? { ...withGrip, rangeIncrement: Math.max(1, Math.min(MAX_RANGE_INCREMENTS, increment)) }
        : withGrip;
    const rider = answers.strikeRider ? { optionId: answers.strikeRider } : null;
    const withRider = injectStrikeRider(withRange, actor, rider);
    const withAugments = injectStrikeAugments(withRider, actor, targets);
    return injectGrants(withAugments, module.name, actor);
}

//Null when the action is a class feature this actor's class does not grant
export function prepareAction({ action, answers, module, actor, targets }: Preparing): ResolvableAction | null {
    const given = answers ?? {};
    const { type, name } = action;

    if ("_feature" in module) {
        if (!actorHasFeatureAction(actor.classOption, name)) return null;
        const hydrated = hydrateFeatureAction(module, actor.classOption);
        return { actionData: injectGrants(hydrated, name, actor), actionType: "global_action" };
    }
    if (type === "weapon") {
        return { actionData: prepareStrike({ module, actor, targets, answers: given }), actionType: type };
    }
    if (type === "spell") {
        return { actionData: injectGrants(module, module.name, actor), actionType: type, castRank: wholeNumber(given.castRank) };
    }
    const granted = injectGrants(module, name, actor);
    //Unchanged means the resolver can address it by name, which is what actionModules expects
    return { actionData: granted === module ? name : granted, actionType: "global_action" };
}
