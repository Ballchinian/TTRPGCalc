import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { buildCharacterPayload, formFromCharacter, type FieldErrors, type SavedSheet } from "./characterForm";
import { startingForm } from "./startingForm";
import { useStatBuilder, type ChangeForm } from "./useStatBuilder";
import type { ImportedCharacter } from "../../utils/importedCharacter";

interface FormSource {
    characterID: string;
    isNew: boolean;
    imported?: ImportedCharacter;
}

export type SheetValues = ReturnType<typeof useCharacterForm>;

export interface SheetProps {
    sheet: SheetValues & { errors: FieldErrors };
}

async function fetchRoster(): Promise<SavedSheet[]> {
    const res = await apiFetch(`${BACKEND_BASE_URL}/characters`, { method: "GET" });
    return res ? res.json() : [];
}

export function useCharacterForm({ characterID, isNew, imported }: FormSource) {
    const [form, setForm] = useState(() => startingForm({ isNew, imported }));
    const [roster, setRoster] = useState<SavedSheet[]>([]);
    const [loadedPayload, setLoadedPayload] = useState<string | null>(null);

    const change = useCallback<ChangeForm>((patch) => setForm(f => ({ ...f, ...(typeof patch === "function" ? patch(f) : patch) })), []);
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
