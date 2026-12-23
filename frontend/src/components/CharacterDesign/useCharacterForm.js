import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { buildCharacterPayload, formFromCharacter } from "./characterForm";
import { startingForm } from "./startingForm";
import { useStatBuilder } from "./useStatBuilder";

async function fetchRoster() {
    const res = await apiFetch(`${BACKEND_BASE_URL}/characters`, { method: "GET" });
    return res ? res.json() : [];
}

export function useCharacterForm({ characterID, isNew, imported }) {
    const [form, setForm] = useState(() => startingForm({ isNew, imported }));
    const [roster, setRoster] = useState([]);
    const [loadedPayload, setLoadedPayload] = useState(null);

    const change = useCallback((patch) => setForm(f => ({ ...f, ...(typeof patch === "function" ? patch(f) : patch) })), []);
    const builder = useStatBuilder(form, change);

    useEffect(() => {
        fetchRoster().then(characters => {
            setRoster(characters);
            const saved = isNew ? null : characters.find(c => c._id === characterID);
            if (!saved) return;
            const loaded = formFromCharacter(saved);
            setForm(loaded);
            setLoadedPayload(JSON.stringify(buildCharacterPayload(loaded)));
        }).catch(console.error);
    }, [characterID, isNew]);

    return { form, change, builder, roster, setRoster, loadedPayload };
}
