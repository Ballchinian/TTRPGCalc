import { useState } from "react";
import { isCoveredByHigher, supersededBy } from "../../../../data/conditionHierarchy";
import { combatantsOf } from "../../../../store/battle/combatants";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import { buildConditionSource } from "../../../../utils/conditionSource";
import { provenanceFromChoice } from "../ConditionSourcePicker";
import { buildDuration, lacksActor, NEEDS_ACTOR } from "./conditionDuration";
import { syncOffGuard } from "./offGuard";

const definitionOf = (name) =>
    useGameDataStore.getState().globalEffects?.find(e => e.name.toLowerCase() === name.toLowerCase());

const blankForm = (name) => (name.toLowerCase() === "persistent"
    ? { name: "persistent", durationType: "manual", remaining: 1, damageType: "", damageAmount: 1, appliedBy: "" }
    : { name, durationType: definitionOf(name)?.defaultDuration?.type ?? "manual", remaining: 1, appliedBy: "" });

function problemWith({ name, durationType, damageType, damageAmount }, actor) {
    if (lacksActor(durationType, actor)) return NEEDS_ACTOR;
    if (name !== "persistent") return null;
    if (!damageType?.trim()) return "Select a damage type for persistent damage.";
    return !damageAmount || damageAmount < 1 ? "Damage amount must be at least 1." : null;
}

function withPersistentDamage(c, { damageType, damageAmount }, { duration, provenance }) {
    const type = damageType.toLowerCase().trim();
    const slug = `persistent ${type}`;
    const effect = { slug, value: damageAmount, damageType: type, duration, source: buildConditionSource(slug, provenance) };
    return { ...c, effects: [...(c.effects || []).filter(e => e.slug !== slug), effect] };
}

function withCondition(c, { name, against }, { duration, provenance }) {
    const slug = name.toLowerCase();
    const current = c.effects || [];
    if (current.some(e => e.slug === slug) || isCoveredByHigher(slug, current)) return c;
    const superseded = supersededBy(slug);
    const effect = {
        slug, value: 1, description: definitionOf(name)?.description, duration,
        source: buildConditionSource(slug, provenance),
        ...(against?.length > 0 && { against }),
    };
    return syncOffGuard({ ...c, effects: [...current.filter(e => !superseded.includes(e.slug)), effect] }, slug, "add");
}

export function useEffectForm(character) {
    const [adding, setAdding] = useState(false);
    const [pending, setPending] = useState(null);
    const close = () => { setPending(null); setAdding(false); };

    const confirm = () => {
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
        pick: (name) => setPending(blankForm(name)),
        patch: (fields) => setPending(p => ({ ...p, ...fields })),
    };
}
