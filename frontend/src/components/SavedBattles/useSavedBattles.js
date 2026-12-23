import { useCallback, useEffect, useState } from "react";
import { useBattleStore } from "../../store/battleStore";
import {
    createSavedBattle, deleteSavedBattle, getSavedBattle, listSavedBattles, shareSavedBattle, unshareSavedBattle,
    updateSavedBattle,
} from "./savedBattlesApi";

function copyName(name, battles) {
    const taken = new Set(battles.map(b => b.name));
    if (!taken.has(`${name} (copy)`)) return `${name} (copy)`;
    let n = 2;
    while (taken.has(`${name} (copy ${n})`)) n += 1;
    return `${name} (copy ${n})`;
}

//The account's saved battles and every change that can be made to one. Each action resolves to
//whether it worked, with the reason left in error.
export function useSavedBattles() {
    const [battles, setBattles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            setBattles(await listSavedBattles());
            setError("");
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => { refresh(); }, [refresh]);

    const run = async (request) => {
        setError("");
        setBusy(true);
        try {
            await request();
            return true;
        } catch (err) {
            setError(err.message);
            return false;
        } finally {
            setBusy(false);
        }
    };

    //Copied client side, which keeps the slot cap and the payload limits on the one create path
    const duplicate = (battle) => run(async () => {
        const full = await getSavedBattle(battle._id);
        await createSavedBattle(copyName(battle.name, battles), full.data, { notes: full.notes ?? "", tags: full.tags ?? [] });
        await refresh();
    });

    const remove = (id) => run(async () => {
        await deleteSavedBattle(id);
        //Detached so a later Save does not try to overwrite the deleted slot
        const { loadedBattle, setLoadedBattle } = useBattleStore.getState();
        if (loadedBattle?.id === id) setLoadedBattle(null);
        await refresh();
    });

    //No data field, so the recorded fight is left exactly as it was
    const edit = (id, fields) => run(async () => { await updateSavedBattle(id, fields); await refresh(); });
    const share = (id) => run(async () => { await shareSavedBattle(id); await refresh(); });
    const unshare = (id) => run(async () => { await unshareSavedBattle(id); await refresh(); });

    return { battles, loading, error, setError, busy, run, duplicate, remove, edit, share, unshare };
}
