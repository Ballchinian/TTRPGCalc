import { useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";

const BLANK = { characters: [], weapons: [], spells: [] };

async function load(path) {
    const res = await apiFetch(`${BACKEND_BASE_URL}${path}`);
    if (!res) return null;
    if (!res.ok) throw new Error(`Failed to load ${path}`);
    return res.json();
}

function forgetDeletedCharacters(characters) {
    const session = readBattleSession();
    const kept = Object.entries(session).filter(([id]) => characters.some(c => c.id === id));
    if (kept.length !== Object.keys(session).length) writeBattleSession(Object.fromEntries(kept));
}

async function loadCharacters() {
    const data = await load("/characters");
    if (!data) return null;
    const characters = data.map(c => ({ id: String(c._id), name: c.characterName }));
    forgetDeletedCharacters(characters);
    return { characters };
}

async function loadItems() {
    const data = await load("/actions");
    return data && {
        weapons: (data.weapons || []).map(w => ({ name: w.name, tags: w.group ? [w.group] : [] })),
        spells: (data.spells || []).map(s => ({ name: s.name, tags: s.tradition ?? [] })),
    };
}

export function useCalculatorData() {
    const [data, setData] = useState(BLANK);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        for (const source of [loadCharacters, loadItems]) {
            source().then(loaded => setData(d => ({ ...d, ...loaded }))).catch(() => setFailed(true));
        }
    }, []);

    return { ...data, failed };
}
