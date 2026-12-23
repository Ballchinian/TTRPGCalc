import { useState } from "react";
import { useBattleStore } from "../../../../store/battleStore";
import { resolveTurn } from "../../../../utils/turn/resolveTurn";
import type { AttackAnswers } from "./attackChoices";

export function useTurnResolver(castRank: number | null) {
    const [resolving, setResolving] = useState(false);

    const resolve = async ({ damageType, riderOption, moved, grip, rangeIncrement }: Partial<AttackAnswers> = {}) => {
        useBattleStore.getState().resetTargetMode();
        setResolving(true);
        try {
            await resolveTurn({
                versatileDamageType: damageType,
                strikeRider: riderOption ? { optionId: riderOption.id } : null,
                movedBeforeStrike: moved,
                grip,
                rangeIncrement,
                consume: riderOption?.consumesCondition ? { slug: riderOption.consumesCondition } : null,
                castRank,
            });
        } finally {
            setResolving(false);
        }
    };

    return { resolving, resolve };
}
