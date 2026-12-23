import { OFF_GUARD } from "../../data/effectNames";
import { buildConditionSource } from "../../utils/conditionSource";
import { changeMember } from "./combatants";

const sustain = (char, effectName, round) => ({
    ...char,
    effects: (char.effects || []).map(e => (e.slug === effectName
        ? { ...e, duration: { ...e.duration, appliedRound: round } }
        : e)),
});

const newOffGuard = (round) => ({
    slug: OFF_GUARD, value: 1, duration: { type: "manual" },
    source: buildConditionSource(OFF_GUARD, { round }),
});

//PF2e: off-guard stays while another condition, such as prone or grabbed, still grants it
function dropCondition(char, effectName, round) {
    const held = char.effects || [];
    const offGuardSources = (char.offGuardSources || []).filter(source => source !== effectName);
    const effects = held.filter(e => e.slug !== effectName && e.slug !== OFF_GUARD);
    if (offGuardSources.length > 0) effects.push(held.find(e => e.slug === OFF_GUARD) ?? newOffGuard(round));
    return { ...char, effects, offGuardSources };
}

const ANSWERS = { sustain, remove: dropCondition };

function answerExpiring(state, { charId, effectName, action }) {
    const isEntry = (e) => e.charId === charId && e.effectName === effectName;
    const entry = state.expiringConditions.find(isEntry);
    const expiringConditions = state.expiringConditions.filter(e => !isEntry(e));
    const answer = ANSWERS[action];
    if (!entry || !answer) return { expiringConditions };

    const member = { side: entry.charSide, id: charId };
    const { parties, target } = changeMember(state, member, c => answer(c, effectName, state.round ?? 1));
    return { expiringConditions, parties, ...(action === "remove" && { target }) };
}

export const createNoticeSlice = (set) => ({
    setLog: (log) => set({ log }),
    setError: (error) => set({ error }),
    setPendingAction: (data) => set({ pendingAction: data }),
    clearPendingAction: () => set({ pendingAction: null }),
    addNichePrompt: (prompt) => set(state => ({ pendingNichePrompts: [...state.pendingNichePrompts, prompt] })),
    resolveNichePrompt: () => set(state => ({ pendingNichePrompts: state.pendingNichePrompts.slice(1) })),
    dismissExpiringCondition: (charId, effectName, action) =>
        set(state => answerExpiring(state, { charId, effectName, action })),
});
