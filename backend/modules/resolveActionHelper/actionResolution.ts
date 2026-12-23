import { effectModules } from "../effects/effectModules/effectModules.ts";
import { buildConditionSource, resolveConditionSource } from "../../utility/conditionSource.ts";
import type { ConditionEffect } from "../../types/action.ts";
import type { Combatant, Defences } from "../../types/combatant.ts";
import type { AppliedCondition, Duration, DurationType, Provenance } from "../../types/condition.ts";

//Each condition here makes the ones it lists redundant
export const CONDITION_COVERS: Record<string, string[]> = {
    restrained: ["grabbed", "immobilized"],
    grabbed: ["immobilized"],
    blinded: ["dazzled"],
};

export function isCoveredByHigher(name: string, effects: Pick<AppliedCondition, "slug">[]): boolean {
    return Object.entries(CONDITION_COVERS).some(
        ([superior, covered]) => covered.includes(name) && effects.some(e => e.slug === superior)
    );
}

export const supersededBy = (name: string): string[] => CONDITION_COVERS[name] ?? [];

//PF2e: immunity to one of these traits blocks the condition as well
const CONDITION_TRAITS: Record<string, string[]> = {
    frightened: ["fear", "emotion", "mental"],
    fleeing: ["fear", "emotion", "mental"],
    confused: ["emotion", "mental"],
    stupefied: ["mental"],
    fascinated: ["emotion", "mental"],
    controlled: ["mental"],
};

export function isImmuneToCondition(char: Defences, slug: string): boolean {
    const immunities = (char.immunities ?? []).map(i => String(i).toLowerCase());
    return [slug, ...(CONDITION_TRAITS[slug] ?? [])].some(name => immunities.includes(name));
}

//These end on the applier's turn, so they carry whose turn that is
export const ACTOR_CLOCK_DURATIONS = new Set<DurationType>(["endOfNextTurn", "startOfNextTurn", "sustained"]);

function stampActorClock(duration: Duration, { actor, round }: Provenance): Duration {
    if (!ACTOR_CLOCK_DURATIONS.has(duration.type) || !actor) return duration;
    return {
        ...duration,
        actorId: duration.actorId ?? actor.id,
        actorName: duration.actorName ?? actor.name,
        appliedRound: duration.appliedRound ?? round ?? 1,
    };
}

const PINNED_FIELDS = ["consumedByIncomingStrike", "endsOnObviousAction"] as const;

//What the action itself fixes on the condition: the one creature it is aimed at, and what ends it early
export const conditionExtras = (effect: ConditionEffect, opponentId: string | null | undefined): Partial<AppliedCondition> => ({
    ...(effect.against === "opponent" && opponentId ? { against: [opponentId] } : {}),
    ...Object.fromEntries(PINNED_FIELDS.filter(key => effect[key] != null).map(key => [key, effect[key]])),
});

export function conditionLevel(slug: string, level = 1): number {
    const cap = effectModules[slug]?.maxLevel;
    return cap != null && cap !== "infinite" ? Math.min(level, cap) : level;
}

function newCondition(slug: string, level: number, duration: Duration, effect: ConditionEffect, provenance: Provenance): AppliedCondition {
    const { castRank, casterDC, opponentId } = provenance;
    return {
        slug, value: level, description: effectModules[slug]?.description, duration,
        source: buildConditionSource(slug, provenance),
        ...(castRank && { counteract: { rank: castRank, dc: casterDC ?? null } }),
        ...conditionExtras(effect, opponentId),
        ...effect.carry,
    };
}

function addCondition(character: Combatant, slug: string, effect: ConditionEffect, provenance: Provenance): Combatant {
    if (isImmuneToCondition(character, slug)) return character;
    const standing = (character.effects ?? []).filter(e => !(e._derived && e.slug === slug));
    if (isCoveredByHigher(slug, standing)) return character;

    const superseded = supersededBy(slug);
    const effects = standing.filter(e => !superseded.includes(e.slug));
    const level = conditionLevel(slug, effect.adjustBy ?? 1);
    const module = effectModules[slug];
    const duration = stampActorClock(effect.duration ?? module?.defaultDuration ?? { type: "manual" }, provenance);

    const existing = effects.find(e => e.slug === slug);
    if (existing) {
        //PF2e: a reapplication keeps the higher level and always refreshes the duration
        const value = Math.max(existing.value, level);
        const source = resolveConditionSource(existing, level, slug, provenance);
        return { ...character, effects: effects.map(e => (e.slug === slug ? { ...e, value, duration, source } : e)) };
    }
    if (!module) {
        console.error(`Unknown effect module: ${slug}`);
        return { ...character, effects };
    }
    return { ...character, effects: [...effects, newCondition(slug, level, duration, effect, provenance)] };
}

export const conditionResolution = (
    characters: Combatant[], effect: ConditionEffect, provenance: Provenance = {},
): Combatant[] => {
    if (!effect.condition || typeof effect.condition !== "string") {
        console.error("conditionResolution: missing or invalid condition name", effect);
        return characters;
    }
    const slug = effect.condition.toLowerCase();
    return characters.map(character => (effect.type === "addCondition"
        ? addCondition(character, slug, effect, provenance)
        : { ...character, effects: (character.effects ?? []).filter(e => e.slug !== slug) }));
};
