import { useBattleStore } from "../../../../store/battleStore";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";

export function useCardTargeting({ side, id, sourceID }: Combatant) {
    const { mode, activeActor, selectedTargetCharacters } = useBattleStore(state => state.target);
    const targetType = useBattleStore(state => state.action.targetType);
    const selectTarget = useBattleStore(state => state.selectTarget);
    const targetable = !mode && (targetType === "single" || targetType === "aoe");

    return {
        isActiveActor: activeActor?.id === id,
        isTarget: selectedTargetCharacters?.some(t => t.id === id) ?? false,
        targetable,
        clickSelects: !!mode || targetable,
        select: () => selectTarget(side, id, sourceID),
    };
}
