import { useState } from "react";
import { isCoveredByHigher, supersededBy } from "../../../../data/conditionHierarchy";
import { combatantsOf } from "../../../../store/battle/combatants";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import { buildConditionSource } from "../../../../utils/conditionSource";
import { provenanceFromChoice } from "../ConditionSourcePicker";
import { buildDuration, lacksActor, NEEDS_ACTOR, type DurationChoice } from "./conditionDuration";
import { syncOffGuard } from "./offGuard";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";
import type { AppliedCondition, Duration, Provenance } from "../../../../../../backend/types/condition.ts";
import type { PickedCharacter } from "../../../../store/battle/battleState";

export interface PendingEffect extends DurationChoice {
    name: string;
    appliedBy: string;
    damageType: string;
    damageAmount: number;
    against?: string[];
}

interface Applied {
    duration: Duration;
    provenance: Provenance;
}

export type EffectForm = ReturnType<typeof useEffectForm>;

const definitionOf = (name: string) =>
    useGameDataStore.getState().globalEffects?.find(e => e.name.toLowerCase() === name.toLowerCase());

const BLANK = { remaining: 1, damageType: "", damageAmount: 1, appliedBy: "" };
const blankForm = (name: string): PendingEffect => (name.toLowerCase() === "persistent"
    ? { ...BLANK, name: "persistent", durationType: "manual" }
    : { ...BLANK, name, durationType: definitionOf(name)?.defaultDuration?.type ?? "manual" });

function problemWith({ name, durationType, damageType, damageAmount }: PendingEffect, actor: PickedCharacter | null) {
    if (lacksActor(durationType, actor)) return NEEDS_ACTOR;
    if (name !== "persistent") return null;
    if (!damageType?.trim()) return "Select a damage type for persistent damage.";
    return !damageAmount || damageAmount < 1 ? "Damage amount must be at least 1." : null;
}

function withPersistentDamage(c: Combatant, { damageType, damageAmount }: PendingEffect, { duration, provenance }: Applied): Combatant {
    const type = damageType.toLowerCase().trim();
    const slug = `persistent ${type}`;
    const effect = { slug, value: damageAmount, damageType: type, duration, source: buildConditionSource(slug, provenance) };
    return { ...c, effects: [...(c.effects || []).filter(e => e.slug !== slug), effect] };
}

function withCondition(c: Combatant, { name, against }: PendingEffect, { duration, provenance }: Applied): Combatant {
    const slug = name.toLowerCase();
    const current = c.effects || [];
    if (current.some(e => e.slug === slug) || isCoveredByHigher(slug, current)) return c;
    const superseded = supersededBy(slug);
    const effect: AppliedCondition = {
        slug, value: 1, description: definitionOf(name)?.description, duration,
        source: buildConditionSource(slug, provenance),
        ...(against?.length && { against }),
    };
    return syncOffGuard({ ...c, effects: [...current.filter(e => !superseded.includes(e.slug)), effect] }, slug, "add");
}

export function useEffectForm(character: Combatant) {
    const [adding, setAdding] = useState(false);
    const [pending, setPending] = useState<PendingEffect | null>(null);
    const close = () => { setPending(null); setAdding(false); };

    const confirm = () => {
        if (!pending) return;
        const { target, round, parties, setError, updateCharacterInList } = useBattleStore.getState();
        const problem = problemWith(pending, target.activeActor);
        if (problem) { setError(problem); return; }
        const applied = {
            duration: buildDuration(pending, target.activeActor, round ?? 1),
            provenance: provenanceFromChoice(pending.appliedBy, combatantsOf(parties), round ?? 1),
        };
        const apply = pending.name === "persistent" ? withPersistentDamage : withCondition;
        updateCharacterInList(character.side, character.id, c => apply(c, pending, applied));
        close();
    };

    return {
        adding, pending, close, confirm,
        open: () => setAdding(true),
        pick: (name: string) => setPending(blankForm(name)),
        patch: (fields: Partial<PendingEffect>) => setPending(p => p && { ...p, ...fields }),
    };
}
