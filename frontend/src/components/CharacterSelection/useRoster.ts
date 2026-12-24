import { useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { useGameDataStore } from "../../store/gameDataStore";
import { forgetCharacterSession } from "../../utils/battleSession";
import type { StoredCharacter } from "../../../../backend/modules/encounter/combatant.ts";

export interface RosterEntry {
    id: string;
    name: string;
    image?: string | null;
}

const CHARACTERS_URL = `${BACKEND_BASE_URL}/characters`;

export function useRoster() {
    const [characters, setCharacters] = useState<RosterEntry[]>([]);

    useEffect(() => {
        apiFetch(CHARACTERS_URL, { method: "GET" })
            .then(res => (res ? res.json() : []))
            .then((data: StoredCharacter[]) => setCharacters(data.map(c => ({ id: c._id, name: c.characterName, image: c.image }))))
            .catch(err => console.error("Error fetching characters:", err));
    }, []);

    const remove = async (id: string) => {
        try {
            const res = await apiFetch(`${CHARACTERS_URL}/${id}`, { method: "DELETE" });
            if (!res?.ok) throw new Error("Failed to delete character");
            setCharacters(all => all.filter(c => c.id !== id));
            forgetCharacterSession(id);
            useGameDataStore.getState().dropCharacter(id);
            return true;
        } catch (err) {
            console.error("Error deleting character:", err);
            return false;
        }
    };

    return { characters, remove };
}
