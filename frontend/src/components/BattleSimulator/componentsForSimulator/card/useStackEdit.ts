import { useState } from "react";
import { supersededBy } from "../../../../data/conditionHierarchy";
import { useBattleStore } from "../../../../store/battleStore";
import { buildConditionSource } from "../../../../utils/conditionSource";
import { buildDuration, lacksActor, NEEDS_ACTOR, type DurationChoice } from "./conditionDuration";
import { syncOffGuard } from "./offGuard";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";
import type { AppliedCondition, Duration } from "../../../../../../backend/types/condition.ts";

export interface StackForm extends DurationChoice {
    effect: AppliedCondition;
    inputValue: string;
    isPersistent: boolean;
    damageType: string;
}

export type StackEdit = ReturnType<typeof useStackEdit>;

export const MAX_STACK = 99;
const PERSISTENT = "persistent ";

const formFor = (effect: AppliedCondition): StackForm => ({
    effect,
    inputValue: String(effect.value),
    durationType: effect.duration?.type ?? "manual",
    remaining: effect.duration?.remaining ?? 1,
    isPersistent: effect.slug.startsWith(PERSISTENT),
    damageType: effect.damageType ?? effect.slug.replace(PERSISTENT, ""),
});

const without = (c: Combatant, slug: string): Combatant => ({ ...c, effects: (c.effects || []).filter(e => e.slug !== slug) });

function editPersistent(c: Combatant, { effect, damageType }: StackForm, value: number, duration: Duration, round: number): Combatant {
    if (value === 0) return without(c, effect.slug);
    const type = (damageType ?? "").toLowerCase().trim();
    const slug = type ? `${PERSISTENT}${type}` : effect.slug;
    const source = (c.effects || []).find(e => e.slug === effect.slug)?.source ?? buildConditionSource(slug, { round });
    const { effects } = without(without(c, effect.slug), slug);
    return { ...c, effects: [...effects, { slug, value, damageType: type, duration, source }] };
}

function editCondition(c: Combatant, { effect: { slug } }: StackForm, value: number, duration: Duration): Combatant {
    if (value === 0) return syncOffGuard(without(c, slug), slug, "remove");
    const superseded = supersededBy(slug);
    return {
        ...c,
        effects: (c.effects || [])
            .filter(e => !superseded.includes(e.slug))
            .map(e => (e.slug === slug ? { ...e, value, duration } : e)),
    };
}

export function useStackEdit(character: Combatant) {
    const [form, setForm] = useState<StackForm | null>(null);
    const close = () => setForm(null);

    const confirm = () => {
        if (!form) return;
        const { target, round, setError, updateCharacterInList } = useBattleStore.getState();
        const value = Number(form.inputValue);
        if (!Number.isInteger(value) || value < 0 || value > MAX_STACK) return;
        if (lacksActor(form.durationType, target.activeActor)) { setError(NEEDS_ACTOR); return; }
        const duration = buildDuration(form, target.activeActor, round ?? 1);
        const edit = form.isPersistent ? editPersistent : editCondition;
        updateCharacterInList(character.side, character.id, c => edit(c, form, value, duration, round ?? 1));
        close();
    };

    return {
        form, close, confirm,
        open: (effect: AppliedCondition) => setForm(formFor(effect)),
        patch: (fields: Partial<StackForm>) => setForm(f => f && { ...f, ...fields }),
    };
}
