import { applyEffectsToChar, commitResolved, type ActionContext } from "../../encounter/commit.ts";
import { byId, swap } from "../creatures.ts";
import type { ConditionEffect } from "../../../types/action.ts";
import type { Combatant } from "../../../types/combatant.ts";
import type { Degree } from "../outcomes.ts";
import type { PathfinderOutcome } from "./findOutcome.ts";

export function landDegree(
    blank: Combatant[], hero: Combatant, targetId: string, degree: Degree<ConditionEffect>, context: ActionContext,
): Combatant[] {
    const onHero = degree.conditions.filter(e => e.target === "activeActor");
    const onTarget = degree.conditions.filter(e => e.target !== "activeActor");
    const target = applyEffectsToChar(byId(blank, targetId), onTarget, context, { opponentId: hero.id });
    const withTarget = swap(blank, target);
    const actor = applyEffectsToChar(byId(withTarget, hero.id), onHero, context, { opponentId: targetId });
    return swap(withTarget, { ...actor, spentRiders: [...new Set([...(actor.spentRiders ?? []), ...degree.spends])] });
}

export function landAutomatic(
    blank: Combatant[], hero: Combatant, applied: NonNullable<PathfinderOutcome["applied"]>, context: ActionContext,
): Combatant[] {
    const spentHero = byId(blank, hero.id);
    const actor = { ...commitResolved(hero, applied.actor, context), actionsRemaining: spentHero.actionsRemaining };
    return applied.targets.reduce((all, target) => {
        const before = byId(all, target.id);
        return swap(all, { ...commitResolved(before, target, context), actionsRemaining: before.actionsRemaining });
    }, swap(blank, actor));
}

export const heldThroughout = (conditions: ConditionEffect[]) => conditions
    .filter(c => c.type === "addCondition" && c.duration?.type === "manual" && c.condition.toLowerCase() !== "prone")
    .map(c => c.condition.toLowerCase());
