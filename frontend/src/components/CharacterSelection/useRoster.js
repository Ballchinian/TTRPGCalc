import { useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { forgetCharacterSession } from "../../utils/battleSession";

const CHARACTERS_URL = `${BACKEND_BASE_URL}/characters`;

export function useRoster() {
    const [characters, setCharacters] = useState([]);

    useEffect(() => {
        apiFetch(CHARACTERS_URL, { method: "GET" })
            .then(res => (res ? res.json() : []))
            .then(data => setCharacters(data.map(c => ({ id: c._id, name: c.characterName, image: c.image }))))
            .catch(err => console.error("Error fetching characters:", err));
    }, []);

    const remove = async (id) => {
        try {
            const res = await apiFetch(`${CHARACTERS_URL}/${id}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Failed to delete character");
            setCharacters(all => all.filter(c => c.id !== id));
            forgetCharacterSession(id);
            return true;
        } catch (err) {
            console.error("Error deleting character:", err);
            return false;
        }
    };

    return { characters, remove };
}
