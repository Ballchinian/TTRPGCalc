import { targetRollsSave } from "../../resolveActionHelper/formatAction.ts";
import { resolveActionHelper } from "../../resolveActionHelper/resolveActionHelper.ts";
import { spendsFromEffects } from "../../classFeatures/classFeatureResolution.ts";
import { effectModules } from "../../effects/effectModules/effectModules.ts";
import { prepareAction } from "../../encounter/prepare.ts";
import { actionCostOf, gatingFlatChecks, targetFlatChecks } from "../../encounter/legality.ts";
import { outcomeEntries } from "../../../utility/mapOutcomes.ts";
import { LOST, type ActionOutcome, type ChosenAction, type Degree, type OutcomeRequest, type RollKind } from "../outcomes.ts";
import type { HouseRules } from "../../../data/houseRules.ts";
import type { Catalog, CatalogAction } from "../../encounter/catalog.ts";
import type { ActionEffect, ConditionEffect } from "../../../types/action.ts";
import type { Combatant } from "../../../types/combatant.ts";
import type { PendingOutcome } from "../../../types/resolution.ts";
import type { Bonuses } from "../../resolveActionHelper/statResolution.ts";

export type SheetBonuses = Record<string, { offensive?: Bonuses; defensive?: Bonuses }>;

export interface PathfinderOutcome extends ActionOutcome<Combatant, ConditionEffect> {
    mapAttacks: number;
    consumesOnActor: string[];
    consumesOnTargets: { targetId: string; slug: string }[];
}

type FindOutcome = (request: OutcomeRequest<Combatant>) => PathfinderOutcome | null;

const D20_FACES = 20;

export const chanceToPass = (dc: number) => Math.min(1, Math.max(0, (D20_FACES + 1 - dc) / D20_FACES));

const sum = <Item>(list: Item[], measure: (item: Item) => number) => list.reduce((total, item) => total + measure(item), 0);

//PF2e: an area does not target creatures, so an unseen one needs no flat check
function chanceToLand(actor: Combatant, targets: Combatant[], action: ChosenAction, module: CatalogAction) {
    const gating = gatingFlatChecks(actor, action.type, (module.traits ?? []).map(t => t.name));
    const gate = gating.reduce((chance, check) => chance * chanceToPass(check.dc), 1);
    const checks = module.targetType === "aoe" ? [] : targetFlatChecks(targets, actor.id);
    return (targetId: string) => gate * chanceToPass(checks.find(c => c.id === targetId)?.dc ?? 0);
}

const conditionOf = (effect: ConditionEffect): ConditionEffect => ({
    ...effect,
    ...(effect.exactValue != null && { adjustBy: effect.exactValue }),
    ...(effect.type === "addCondition" && {
        duration: effect.duration ?? effectModules[effect.condition.toLowerCase()]?.defaultDuration,
    }),
});

function degreesOf({ resolvedOutcomes, chances }: PendingOutcome, landing: number): Degree<ConditionEffect>[] {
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

function automaticOutcome(
    result: ReturnType<typeof resolveActionHelper>, targets: Combatant[], landingOf: (targetId: string) => number,
): Pick<PathfinderOutcome, "applied" | "perTarget"> {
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

export function makeOutcomes(
    { catalog, bonuses = {}, houseRules }: { catalog: Catalog; bonuses?: SheetBonuses; houseRules?: HouseRules },
): FindOutcome {
    const known = new Map<string, PathfinderOutcome | null>();

    const resolve = ({ actor, targets, action }: OutcomeRequest<Combatant>): PathfinderOutcome | null => {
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
            { lite: true, actionName: action.name, houseRules },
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
            area: module.targetType === "aoe",
            rolls: rollKindOf(module),
            cost: costOf(module, action.type),
            mapAttacks: result.updatedActiveActor.mapAttacks ?? 0,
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

function rollKindOf({ check }: CatalogAction): RollKind | null {
    if (!check) return null;
    if (targetRollsSave(check)) return "save";
    return check.targetStat === "ac" ? "attack" : "skill";
}

const costOf = (module: CatalogAction, type: string) => actionCostOf(type === "weapon" ? { weapon: module } : { module });
