import { OFF_GUARD } from "../../data/effectNames.js";
import { buildConditionSource } from "../../utils/conditionSource.js";

//PF2e: off-guard always gives a fixed -2 circumstance penalty to AC
const OFF_GUARD_PENALTY = 2;

//provenance: only used for a "manual" toggle; a feeding condition supplies its own (see below)
export const manageOffGuardFrontend = (target, sourceCondition, action = "add", provenance = {}) => {
    const offGuardSources = target.offGuardSources || [];
    const effects = target.effects || [];

    if (action === "add") {
        const newSources = offGuardSources.includes(sourceCondition)
            ? offGuardSources
            : [...offGuardSources, sourceCondition];
        /*
            Off-guard is granted by another condition, so it inherits that condition's applier rather
            than looking self-applied. It still gets its own instanceId: sharing the feeding
            condition's id would make the two count as one instance in the recap breakdown.
            A "manual" toggle has no feeding condition, so it carries whatever the player named as
            its source instead: usually flanking, which credits nobody.
        */
        const feeding = effects.find(e => e.slug === sourceCondition)?.source ?? null;
        const source = buildConditionSource(OFF_GUARD, feeding
            ? { actor: feeding.appliedBy, round: feeding.appliedRound, actionName: feeding.appliedByAction, origin: feeding.origin }
            : provenance);
        const newEffects = effects.some(e => e.slug === OFF_GUARD)
            ? effects
            : [...effects, {
                slug: OFF_GUARD, value: 1,
                description: `You're distracted or otherwise unable to focus your full attention on defense. You take a -2 circumstance penalty to AC.`,
                source: feeding ? { ...source, viaCondition: sourceCondition } : source,
            }];
        return { ...target, offGuardSources: newSources, effects: newEffects };
    }

    if (action === "remove") {
        const newSources = offGuardSources.filter(src => src !== sourceCondition);
        const newEffects = newSources.length === 0
            ? effects.filter(e => e.slug !== OFF_GUARD)
            : effects;
        return { ...target, offGuardSources: newSources, effects: newEffects };
    }

    return target;
};
