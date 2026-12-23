import { useState } from "react";
import { useBattleStore } from "../../../../store/battleStore";
import { logNote } from "../../../../utils/logNote";
import { syncOffGuard } from "./offGuard";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";
import type { AppliedCondition } from "../../../../../../backend/types/condition.ts";
import type { CounteractResult } from "../CounteractModal";

export type Counteract = ReturnType<typeof useCounteract>;

export function useCounteract(character: Combatant) {
    const [effect, setEffect] = useState<AppliedCondition | null>(null);
    const actor = useBattleStore(state => state.getCharByRef(state.target.activeActor));

    const resolve = ({ works, outcome, dc, counteractRank, targetRank }: CounteractResult) => {
        if (!effect) return;
        setEffect(null);
        const { slug } = effect;
        const verdict = `${works ? "counteracted" : "failed to counteract"} ${slug} on ${character.name}`;
        logNote(
            `${actor?.name ?? "Someone"} -> Counteract`,
            `${verdict} (${outcome} against DC ${dc}, rank ${counteractRank} against rank ${targetRank}).`,
        );
        if (!works) return;
        useBattleStore.getState().updateCharacterInList(character.side, character.id, c =>
            syncOffGuard({ ...c, effects: (c.effects || []).filter(e => e.slug !== slug) }, slug, "remove"));
    };

    return { effect, actor, resolve, open: setEffect, close: () => setEffect(null) };
}
