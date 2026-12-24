import { OFF_GUARD } from "../../data/effectNames";
import { buildConditionSource } from "../../utils/conditionSource";
import { changeMember } from "./combatants";
import { moveOnWhenSpent } from "./spendingSlice";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { AppliedCondition } from "../../../../backend/types/condition.ts";
import type { BattleState, ExpiryAnswer, GetBattle, NoticeActions, SetBattle } from "./battleState";

type AnswerExpiry = (char: Combatant, effectName: string, round: number) => Combatant;

const sustain: AnswerExpiry = (char, effectName, round) => ({
    ...char,
    effects: (char.effects || []).map(e => (e.slug === effectName && e.duration
        ? { ...e, duration: { ...e.duration, appliedRound: round } }
        : e)),
});

const newOffGuard = (round: number): AppliedCondition => ({
    slug: OFF_GUARD, value: 1, duration: { type: "manual" },
    source: buildConditionSource(OFF_GUARD, { round }),
});

//PF2e: off-guard stays while another condition, such as prone or grabbed, still grants it
const dropCondition: AnswerExpiry = (char, effectName, round) => {
    const held = char.effects || [];
    const offGuardSources = (char.offGuardSources || []).filter(source => source !== effectName);
    const effects = held.filter(e => e.slug !== effectName && e.slug !== OFF_GUARD);
    if (offGuardSources.length > 0) effects.push(held.find(e => e.slug === OFF_GUARD) ?? newOffGuard(round));
    return { ...char, effects, offGuardSources };
};

const ANSWERS: Partial<Record<ExpiryAnswer, AnswerExpiry>> = { sustain, remove: dropCondition };

function answerExpiring(
    state: BattleState, { charId, effectName, action }: { charId: string; effectName: string; action: ExpiryAnswer },
): Partial<BattleState> {
    const isEntry = (e: BattleState["expiringConditions"][number]) => e.charId === charId && e.effectName === effectName;
    const entry = state.expiringConditions.find(isEntry);
    const expiringConditions = state.expiringConditions.filter(e => !isEntry(e));
    const answer = ANSWERS[action];
    if (!entry || !answer) return { expiringConditions };

    const member = { side: entry.charSide, id: charId };
    const { parties, target } = changeMember(state, member, c => answer(c, effectName, state.round ?? 1));
    return { expiringConditions, parties, ...(action === "remove" && { target }) };
}

export const createNoticeSlice = (set: SetBattle, get: GetBattle): NoticeActions => ({
    setLog: (log) => set({ log }),
    setError: (error) => set({ error }),
    setPendingAction: (pendingAction) => set({ pendingAction }),
    clearPendingAction: () => {
        set({ pendingAction: null });
        moveOnWhenSpent(get);
    },
    addNichePrompt: (prompt) => set(state => ({ pendingNichePrompts: [...state.pendingNichePrompts, prompt] })),
    resolveNichePrompt: () => {
        set(state => ({ pendingNichePrompts: state.pendingNichePrompts.slice(1) }));
        moveOnWhenSpent(get);
    },
    dismissExpiringCondition: (charId, effectName, action) =>
        set(state => answerExpiring(state, { charId, effectName, action })),
});
