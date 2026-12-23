import { useState } from "react";
import { previewBattle } from "./recapMetrics";
import { getSavedBattle } from "./savedBattlesApi";

/*
    Which rows are open, and enough of each opened battle to recognise it without loading it over the
    one in progress. Fetched once per battle, so reopening a row costs nothing.
*/
export function useBattlePreviews() {
    const [previews, setPreviews] = useState({});
    const [expanded, setExpanded] = useState([]);

    const toggleExpanded = async (id) => {
        if (expanded.includes(id)) { setExpanded(ids => ids.filter(x => x !== id)); return; }
        setExpanded(ids => [...ids, id]);
        if (previews[id]) return;

        const store = (entry) => setPreviews(p => ({ ...p, [id]: entry }));
        store({ loading: true });
        try {
            const battle = await getSavedBattle(id);
            const preview = previewBattle(battle.data);
            store(preview.ok ? { data: preview, battle } : { error: preview.reason, battle });
        } catch (err) {
            store({ error: err.message });
        }
    };

    return { previews, expanded, toggleExpanded };
}
