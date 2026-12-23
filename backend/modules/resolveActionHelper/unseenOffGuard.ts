import { buildConditionSource } from "../../utility/conditionSource.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { NewId } from "../../types/condition.ts";

const UNSEEN_SLUGS = new Set(["hidden", "undetected"]);

//PF2e: a creature you are hidden from is off-guard to you, and only to you
export function withUnseenOffGuard(target: Combatant, actor: Combatant, newId: NewId | null): Combatant {
    const unseen = (actor.effects ?? []).find(e => UNSEEN_SLUGS.has(e.slug) && (!e.against || e.against.includes(target.id)));
    if (!unseen) return target;
    return {
        ...target,
        effects: [...(target.effects ?? []), {
            slug: "off-guard", value: 1, _derived: true, against: [actor.id],
            source: buildConditionSource("off-guard", { origin: unseen.slug, newId }),
            duration: { type: "manual" },
        }],
    };
}

export const withoutDerivedConditions = (char: Combatant): Combatant => ((char.effects ?? []).some(e => e._derived)
    ? { ...char, effects: char.effects.filter(e => !e._derived) }
    : char);
