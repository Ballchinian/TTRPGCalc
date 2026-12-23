import { useState } from "react";
import { useBattleStore } from "../../../../store/battleStore";
import { logNote } from "../../../../utils/logNote";
import { syncOffGuard } from "./offGuard";

export function useCounteract(character) {
    const [effect, setEffect] = useState(null);
    const actor = useBattleStore(state => state.getCharByRef(state.target.activeActor));

    const resolve = ({ works, outcome, dc, counteractRank, targetRank }) => {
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
