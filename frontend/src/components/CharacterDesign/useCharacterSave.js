import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { forgetCharacterSession } from "../../utils/battleSession";
import { buildCharacterPayload, findFormErrors } from "./characterForm";

const createCharacter = (payload) => apiFetch(`${BACKEND_BASE_URL}/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
});

const updateCharacter = (characterID, payload) => apiFetch(`${BACKEND_BASE_URL}/characters/${characterID}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
});

function publishUpdate(updated, characterID) {
    useGameDataStore.getState().upsertCharacter(updated);
    useBattleStore.getState().syncPartyStats([updated]);
    //Edited stats invalidate the battle bonuses stored for this character
    forgetCharacterSession(characterID);
}

async function autoSave(values, snapshot, characterID) {
    if (!values || !snapshot || Object.keys(findFormErrors(values, characterID)).length > 0) return;
    const payload = buildCharacterPayload(values);
    if (JSON.stringify(payload) === snapshot) return;
    try {
        const res = await updateCharacter(characterID, payload);
        if (!res || !res.ok) return;
        publishUpdate(await res.json(), characterID);
    } catch { /* best-effort autosave; nothing to surface once unmounted */ }
}

//Saving by the button, and saving an existing character's edits when the page is left without it
export function useCharacterSave({ characterID, isNew, form, onSaved }) {
    const { values, loadedSnapshotRef, setCharacterStorage } = form;
    const [errors, setErrors] = useState({});

    //Written on every render, because the unmount effect closes over the first one's values
    const latestRef = useRef(null);
    latestRef.current = values;
    const skipAutoSaveRef = useRef(isNew);

    useEffect(() => () => {
        if (!skipAutoSaveRef.current) autoSave(latestRef.current, loadedSnapshotRef.current, characterID);
    }, [characterID]); // eslint-disable-line react-hooks/exhaustive-deps

    const saveNew = async (payload) => {
        const res = await createCharacter(payload);
        if (!res.ok) { setErrors({ server: "Failed to save character. Please try again." }); return false; }
        const saved = await res.json();
        setCharacterStorage(prev => [...prev, saved]);
        //Game data is fetched once per page load, so the Add Hero list only learns of it from here
        useGameDataStore.getState().upsertCharacter(saved);
        return true;
    };

    const saveExisting = async (payload) => {
        const res = await updateCharacter(characterID, payload);
        if (!res.ok) { setErrors({ server: "Failed to update character. Please try again." }); return false; }
        const updated = await res.json();
        setCharacterStorage(prev => prev.map(c => c._id === characterID ? updated : c));
        publishUpdate(updated, characterID);
        return true;
    };

    const save = async () => {
        const found = findFormErrors(values, characterID);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        const payload = buildCharacterPayload(values);
        try {
            if (!(isNew ? await saveNew(payload) : await saveExisting(payload))) return;
            skipAutoSaveRef.current = true;
            onSaved();
        } catch (err) {
            console.error(err);
            setErrors({ server: "An unexpected error occurred." });
        }
    };

    return { errors, setErrors, save };
}
