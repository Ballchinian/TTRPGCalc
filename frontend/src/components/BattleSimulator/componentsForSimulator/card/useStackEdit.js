import { useState } from "react";
import { supersededBy } from "../../../../data/conditionHierarchy";
import { useBattleStore } from "../../../../store/battleStore";
import { buildConditionSource } from "../../../../utils/conditionSource";
import { buildDuration, lacksActor, NEEDS_ACTOR } from "./conditionDuration";
import { syncOffGuard } from "./offGuard";

export const MAX_STACK = 99;
const PERSISTENT = "persistent ";

const formFor = (effect) => ({
    effect,
    inputValue: String(effect.value),
    durationType: effect.duration?.type ?? "manual",
    remaining: effect.duration?.remaining ?? 1,
    isPersistent: effect.slug.startsWith(PERSISTENT),
    damageType: effect.damageType ?? effect.slug.replace(PERSISTENT, ""),
});

const without = (c, slug) => ({ ...c, effects: (c.effects || []).filter(e => e.slug !== slug) });

function editPersistent(c, { effect, damageType }, value, duration, round) {
    if (value === 0) return without(c, effect.slug);
    const type = (damageType ?? "").toLowerCase().trim();
    const slug = type ? `${PERSISTENT}${type}` : effect.slug;
    const source = (c.effects || []).find(e => e.slug === effect.slug)?.source ?? buildConditionSource(slug, { round });
    const { effects } = without(without(c, effect.slug), slug);
    return { ...c, effects: [...effects, { slug, value, damageType: type, duration, source }] };
}

function editCondition(c, { effect: { slug } }, value, duration) {
    if (value === 0) return syncOffGuard(without(c, slug), slug, "remove");
    const superseded = supersededBy(slug);
    return {
        ...c,
        effects: (c.effects || [])
            .filter(e => !superseded.includes(e.slug))
            .map(e => (e.slug === slug ? { ...e, value, duration } : e)),
    };
}

export function useStackEdit(character) {
    const [form, setForm] = useState(null);
    const close = () => setForm(null);

    const confirm = () => {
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
        open: (effect) => setForm(formFor(effect)),
        patch: (fields) => setForm(f => ({ ...f, ...fields })),
    };
}
