import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { forgetCharacterSession } from "../../utils/battleSession";
import { buildCharacterPayload, findFormErrors, type FieldErrors, type SavedSheet } from "./characterForm";
import type { SheetValues } from "./useCharacterForm";

type LatestValues = Pick<SheetValues, "form" | "roster" | "loadedPayload">;

interface SaveSetup {
    characterID: string;
    isNew: boolean;
    sheet: SheetValues;
    onSaved: () => void;
}

const send = (method: string, path: string, payload: object) => apiFetch(`${BACKEND_BASE_URL}/characters${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
});
const createCharacter = (payload: object) => send("POST", "", payload);
const updateCharacter = (characterID: string, payload: object) => send("PUT", `/${characterID}`, payload);

function publishUpdate(updated: SavedSheet, characterID: string) {
    useGameDataStore.getState().upsertCharacter(updated);
    useBattleStore.getState().syncPartyStats([updated]);
    forgetCharacterSession(characterID);
}

async function autoSave({ form, roster, loadedPayload }: LatestValues, characterID: string) {
    if (!loadedPayload || Object.keys(findFormErrors({ ...form, characterStorage: roster }, characterID)).length > 0) return;
    const payload = buildCharacterPayload(form);
    if (JSON.stringify(payload) === loadedPayload) return;
    try {
        const res = await updateCharacter(characterID, payload);
        if (res?.ok) publishUpdate(await res.json(), characterID);
    } catch { /* the page is gone, so there is nowhere to show a failure */ }
}

function useSaveOnLeave(latestValues: LatestValues, characterID: string, isNew: boolean) {
    const latest = useRef(latestValues);
    latest.current = latestValues;
    const isSaved = useRef(isNew);
    useEffect(() => () => { if (!isSaved.current) autoSave(latest.current, characterID); }, [characterID]);
    return { markSaved: () => { isSaved.current = true; } };
}

export function useCharacterSave({ characterID, isNew, sheet, onSaved }: SaveSetup) {
    const { form, roster, setRoster, loadedPayload } = sheet;
    const [errors, setErrors] = useState<FieldErrors>({});
    const { markSaved } = useSaveOnLeave({ form, roster, loadedPayload }, characterID, isNew);

    const save = async () => {
        const found = findFormErrors({ ...form, characterStorage: roster }, characterID);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        const payload = buildCharacterPayload(form);
        try {
            const res = await (isNew ? createCharacter(payload) : updateCharacter(characterID, payload));
            if (!res?.ok) { setErrors({ server: `Failed to ${isNew ? "save" : "update"} character. Please try again.` }); return; }
            const saved: SavedSheet = await res.json();
            setRoster(characters => [...characters.filter(c => c._id !== saved._id), saved]);
            if (isNew) useGameDataStore.getState().upsertCharacter(saved);
            else publishUpdate(saved, characterID);
            markSaved();
            onSaved();
        } catch (err) {
            console.error(err);
            setErrors({ server: "An unexpected error occurred." });
        }
    };

    return { errors, setErrors, save };
}
