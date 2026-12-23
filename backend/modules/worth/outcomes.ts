/*
    What an action can come to against each of its targets: every degree of success with its chance, the
    exact average damage it deals and the conditions it leaves. Nothing is rolled and nothing is applied.
*/

import { resolveActionHelper } from "../resolveActionHelper/resolveActionHelper.ts";
import { spendsFromEffects } from "../classFeatures/classFeatureResolution.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { prepareAction } from "../encounter/prepare.ts";
import { actionCostOf, gatingFlatChecks, targetFlatChecks } from "../encounter/legality.ts";
import { outcomeEntries } from "../../utility/mapOutcomes.ts";
import type { Catalog, CatalogAction } from "../encounter/catalog.ts";
import type { Outcome } from "../../data/outcomeDefs.ts";
import type { ActionEffect, ConditionEffect } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { PendingOutcome } from "../../types/resolution.ts";
import type { Bonuses } from "../resolveActionHelper/statResolution.ts";

const D20_FACES = 20;

//The degree reported when a flat check loses the action before it does anything
export const LOST = "flatCheckFailed";

//An action as a comparison names it
export interface ChosenAction {
    type: string;
    name: string;
    castRank?: number | null;
}

//One way an action can go against one target
export interface Degree {
    degree: Outcome | typeof LOST;
    chance: number;
    damage: number;
    conditions: ConditionEffect[];
    spends: string[];
}

export interface TargetDegrees {
    id: string;
    degrees: Degree[];
}

export interface ActionOutcome {
    applied: { actor: Combatant; targets: Combatant[] } | null;
    perTarget: TargetDegrees[];
    module: CatalogAction;
    cost: number;
    mapAttacks: number;
    consumesOnActor: string[];
    consumesOnTargets: { targetId: string; slug: string }[];
}

interface OutcomeRequest {
    actor: Combatant;
    targets: Combatant[];
    action: ChosenAction;
}

export type FindOutcome = (request: OutcomeRequest) => ActionOutcome | null;

//Typed-in bonuses by the sheet they belong to
export type SheetBonuses = Record<string, { offensive?: Bonuses; defensive?: Bonuses }>;

export const chanceToPass = (dc: number) => Math.min(1, Math.max(0, (D20_FACES + 1 - dc) / D20_FACES));

const sum = <Item>(list: Item[], measure: (item: Item) => number) => list.reduce((total, item) => total + measure(item), 0);

//An area does not pick its targets, so not seeing one of them costs it nothing
function chanceToLand(actor: Combatant, targets: Combatant[], action: ChosenAction, module: CatalogAction) {
    const gating = gatingFlatChecks(actor, action.type, (module.traits ?? []).map(t => t.name));
    const gate = gating.reduce((chance, check) => chance * chanceToPass(check.dc), 1);
    const checks = module.targetType === "aoe" ? [] : targetFlatChecks(targets, actor.id);
    return (targetId: string) => gate * chanceToPass(checks.find(c => c.id === targetId)?.dc ?? 0);
}

//The exact value rides on the condition, and an unstated duration is the condition's own
const conditionOf = (effect: ConditionEffect): ConditionEffect => ({
    ...effect,
    ...(effect.exactValue != null && { adjustBy: effect.exactValue }),
    ...(effect.type === "addCondition" && {
        duration: effect.duration ?? effectModules[effect.condition.toLowerCase()]?.defaultDuration,
    }),
});

function degreesOf({ resolvedOutcomes, chances }: PendingOutcome, landing: number): Degree[] {
    const degrees = outcomeEntries<ActionEffect[]>(resolvedOutcomes).map(([degree, effects]) => ({
        degree,
        chance: (chances?.[degree] ?? 0) * landing,
        damage: sum(effects.filter(e => e.type === "damage"), e => e.exactValue ?? 0),
        conditions: effects.flatMap(e => (e.type === "addCondition" || e.type === "removeCondition" ? [conditionOf(e)] : [])),
        spends: spendsFromEffects(effects),
    }));
    return landing < 1
        ? [...degrees, { degree: LOST, chance: 1 - landing, damage: 0, conditions: [], spends: [] }]
        : degrees;
}

/*
    An action without a roll has one result, which the resolver has already applied. Its characters come
    back as `applied` so a buff on several allies lands as one thing.
*/
function automaticOutcome(
    result: ReturnType<typeof resolveActionHelper>, targets: Combatant[], landingOf: (targetId: string) => number,
): Pick<ActionOutcome, "applied" | "perTarget"> {
    return {
        applied: { actor: result.updatedActiveActor, targets: result.updatedTargetCharacters },
        perTarget: targets.map(({ id }) => ({
            id,
            degrees: [{
                degree: "success", chance: landingOf(id), damage: result.exactDamageByTarget[id] ?? 0,
                conditions: [], spends: [],
            }],
        })),
    };
}

const stateKey = (c: Combatant) => [
    c.id, c.mapAttacks ?? 0, c.spentRiders ?? [],
    (c.effects ?? []).map(e => [e.slug, e.value, e.against ?? null, e.consumedByIncomingStrike ?? null]),
];

/*
    One resolver for a whole comparison. The same Strike comes up in most of the worlds compared, so
    results are kept by everything that can change them.
*/
export function makeOutcomes({ catalog, bonuses = {} }: { catalog: Catalog; bonuses?: SheetBonuses }): FindOutcome {
    const known = new Map<string, ActionOutcome | null>();

    const resolve = ({ actor, targets, action }: OutcomeRequest): ActionOutcome | null => {
        const module = catalog.lookup(action.name, action.type);
        const answers = {
            castRank: action.castRank,
            critSpecGroup: action.type === "weapon" && actor.critSpec ? module?.group : null,
        };
        const payload = module && prepareAction({ action, answers, module, actor, targets });
        if (!payload) return null;

        const defensive = Object.fromEntries(targets.map(t => [t.sourceID, bonuses[t.sourceID]?.defensive ?? {}]));
        const result = resolveActionHelper(
            actor, targets, payload, "choose", bonuses[actor.sourceID]?.offensive ?? {}, defensive,
            { lite: true, actionName: action.name },
        );
        const prepared = typeof payload.actionData === "object" ? payload.actionData : null;
        const landingOf = chanceToLand(actor, targets, action, module);
        const outcome = result.pendingOutcomes
            ? {
                applied: null,
                perTarget: result.pendingOutcomes.map(p => ({ id: p.id, degrees: degreesOf(p, landingOf(p.id)) })),
            }
            : automaticOutcome(result, targets, landingOf);
        return {
            ...outcome,
            module,
            cost: costOf(module, action.type),
            mapAttacks: result.updatedActiveActor.mapAttacks ?? 0,
            //Spent by making the Strike, hit or miss
            consumesOnActor: prepared?.consumesConditions ?? [],
            consumesOnTargets: prepared?.consumesTargetConditions ?? [],
        };
    };

    return (request) => {
        const { actor, targets, action } = request;
        const key = JSON.stringify([action.type, action.name, action.castRank ?? null, stateKey(actor), targets.map(stateKey)]);
        const seen = known.get(key);
        if (seen !== undefined) return seen;
        const outcome = resolve(request);
        known.set(key, outcome);
        return outcome;
    };
}

export const costOf = (module: CatalogAction, type: string) => actionCostOf(type === "weapon" ? { weapon: module } : { module });
