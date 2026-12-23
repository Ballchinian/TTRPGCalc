import { OFF_GUARD } from "../../data/effectNames";
import { buildConditionSource } from "../../utils/conditionSource";

/*
    Restamps the round the condition was applied in, which is the clock the expiry check reads. The
    action it costs is spent on the caster's card, as the app does not know which of their three it was.
*/
const sustain = (char, effectName, round) => ({
    ...char,
    effects: (char.effects || []).map(e => e.slug === effectName
        ? { ...e, duration: { ...e.duration, appliedRound: round } }
        : e),
});

function dropCondition(c, effectName, round) {
    const newSources = (c.offGuardSources || []).filter(src => src !== effectName);
    const existingOffGuard = (c.effects || []).find(e => e.slug === OFF_GUARD);
    let newEffects = (c.effects || []).filter(e => e.slug !== effectName && e.slug !== OFF_GUARD);
    //Off-guard stays while another condition, such as prone or grabbed, still grants it
    if (newSources.length > 0) {
        newEffects = [...newEffects, existingOffGuard ?? {
            slug: OFF_GUARD, value: 1, duration: { type: "manual" },
            source: buildConditionSource(OFF_GUARD, { round }),
        }];
    }
    return { ...c, effects: newEffects, offGuardSources: newSources };
}

export const createNoticeSlice = (set) => ({
    setLog: (log) => set({ log }),

    setError: (error) => set({ error }),

    setPendingAction: (data) => set({ pendingAction: data }),

    clearPendingAction: () => set({ pendingAction: null }),

    addNichePrompt: (prompt) => set(state => ({ pendingNichePrompts: [...state.pendingNichePrompts, prompt] })),

    resolveNichePrompt: () => set(state => ({ pendingNichePrompts: state.pendingNichePrompts.slice(1) })),

    //action is "sustain", "remove", or anything else to dismiss the notice and leave the condition
    dismissExpiringCondition: (charId, effectName, action) => set(state => {
        const isEntry = (e) => e.charId === charId && e.effectName === effectName;
        const entry = state.expiringConditions.find(isEntry);
        const expiringConditions = state.expiringConditions.filter(e => !isEntry(e));
        const key = entry?.charSide === "hero" ? "heroes" : "foes";
        const round = state.round ?? 1;
        const update = { sustain: c => sustain(c, effectName, round), remove: c => dropCondition(c, effectName, round) }[action];
        if (!entry || !update) return { expiringConditions };

        const updatedList = state.parties[key].map(c => c.id === charId ? update(c) : c);
        const parties = { ...state.parties, [key]: updatedList };
        if (action === "sustain") return { expiringConditions, parties };
        const selectedTargetCharacters = state.target.selectedTargetCharacters.map(t =>
            t.id === charId && t.side === entry.charSide ? (updatedList.find(c => c.id === charId) || t) : t
        );
        return { expiringConditions, parties, target: { ...state.target, selectedTargetCharacters } };
    }),
});
