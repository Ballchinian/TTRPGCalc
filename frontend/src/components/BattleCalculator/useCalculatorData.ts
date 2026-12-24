import { useEffect, useState } from "react";
import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import { withLibrary } from "../../../../backend/modules/library/library.ts";
import { combatantsOf } from "../../store/battle/combatants";
import { useBattleStore } from "../../store/battleStore";
import type { StoredCharacter } from "../../../../backend/modules/encounter/combatant.ts";
import type { SavedItems } from "../../store/gameDataStore";

export interface PickerCharacter {
    id: string;
    name: string;
}

export interface PickerItem {
    name: string;
    tags: string[];
    description?: string;
}

interface CalculatorData {
    characters: PickerCharacter[];
    weapons: PickerItem[];
    spells: PickerItem[];
}

type LoadPart = () => Promise<Partial<CalculatorData> | null>;

const BLANK: CalculatorData = { characters: [], weapons: [], spells: [] };

async function load<Loaded>(path: string): Promise<Loaded | null> {
    const res = await apiFetch(`${BACKEND_BASE_URL}${path}`);
    if (!res) return null;
    if (!res.ok) throw new Error(`Failed to load ${path}`);
    return res.json();
}

function forgetDeletedCharacters(characters: PickerCharacter[]) {
    const session = readBattleSession();
    const onBoard = combatantsOf(useBattleStore.getState().parties).map(c => c.sourceID);
    const known = new Set([...characters.map(c => c.id), ...onBoard]);
    const kept = Object.entries(session).filter(([id]) => known.has(id));
    if (kept.length !== Object.keys(session).length) writeBattleSession(Object.fromEntries(kept));
}

const loadCharacters: LoadPart = async () => {
    const data = await load<StoredCharacter[]>("/characters");
    if (!data) return null;
    const characters = data.map(c => ({ id: String(c._id), name: c.characterName }));
    forgetDeletedCharacters(characters);
    return { characters };
};

const loadItems: LoadPart = async () => {
    const data = await load<SavedItems>("/actions");
    if (!data) return null;
    const { weapons, spells } = withLibrary(data);
    return {
        weapons: weapons.map(({ name, description, group }) => ({ name, description, tags: group ? [group] : [] })),
        spells: spells.map(({ name, description, tradition }) => ({ name, description, tags: tradition ?? [] })),
    };
};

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
