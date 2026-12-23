/*
    What an action can come to against each of its targets: every degree of success with its chance, the
    exact average damage it deals and the conditions it leaves. Nothing is rolled and nothing is applied.
*/

import { resolveActionHelper } from "../resolveActionHelper/resolveActionHelper.ts";
import { spendsFromEffects } from "../classFeatures/classFeatureResolution.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { prepareAction } from "../encounter/prepare.ts";
import { actionCostOf, gatingFlatChecks, targetFlatChecks } from "../encounter/legality.ts";

const D20_FACES = 20;

//The degree reported when a flat check loses the action before it does anything
export const LOST = "flatCheckFailed";

export const chanceToPass = (dc) => Math.min(1, Math.max(0, (D20_FACES + 1 - dc) / D20_FACES));

const sum = (list, measure) => list.reduce((total, item) => total + measure(item), 0);

//An area does not pick its targets, so not seeing one of them costs it nothing
function chanceToLand(actor, targets, action, module) {
    const gating = gatingFlatChecks(actor, action.type, (module.traits ?? []).map(t => t.name ?? t));
    const gate = gating.reduce((chance, check) => chance * chanceToPass(check.dc), 1);
    const checks = module.targetType === "aoe" ? [] : targetFlatChecks(targets, actor.id);
    return (targetId) => gate * chanceToPass(checks.find(c => c.id === targetId)?.dc ?? 0);
}

//The exact value rides on the condition, and an unstated duration is the condition's own
const conditionOf = (effect) => ({
    ...effect,
    ...(effect.exactValue != null && { adjustBy: effect.exactValue }),
    ...(effect.type === "addCondition" && {
        duration: effect.duration ?? effectModules[effect.condition.toLowerCase()]?.defaultDuration,
    }),
});

function degreesOf({ resolvedOutcomes, chances }, landing) {
    const degrees = Object.entries(resolvedOutcomes).map(([degree, effects]) => ({
        degree,
        chance: (chances?.[degree] ?? 0) * landing,
        damage: sum(effects.filter(e => e.type === "damage"), e => e.exactValue ?? 0),
        conditions: effects.filter(e => e.type === "addCondition" || e.type === "removeCondition").map(conditionOf),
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
function automaticOutcome(result, targets, landingOf) {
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

const stateKey = (c) => [
    c.id, c.mapAttacks ?? 0, c.spentRiders ?? [],
    (c.effects ?? []).map(e => [e.slug, e.value, e.against ?? null, e.consumedByIncomingStrike ?? null]),
];

/*
    One resolver for a whole comparison. The same Strike comes up in most of the worlds compared, so
    results are kept by everything that can change them.
*/
export function makeOutcomes({ catalog, bonuses = {} }) {
    const known = new Map();

    const resolve = ({ actor, targets, action }) => {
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
            consumesOnActor: payload.actionData?.consumesConditions ?? [],
            consumesOnTargets: payload.actionData?.consumesTargetConditions ?? [],
        };
    };

    return (request) => {
        const { actor, targets, action } = request;
        const key = JSON.stringify([action.type, action.name, action.castRank ?? null, stateKey(actor), targets.map(stateKey)]);
        if (!known.has(key)) known.set(key, resolve(request));
        return known.get(key);
    };
}

export const costOf = (module, type) => actionCostOf(type === "weapon" ? { weapon: module } : { module });
