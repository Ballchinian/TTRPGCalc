import { useEffect, useState } from "react";
import { useBattleStore } from "../../store/battleStore";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import type { PickerCharacter } from "./useCalculatorData";

export type BonusValues = Record<string, number>;

export type OffensiveBonuses = Record<string, { attack?: BonusValues; damage?: BonusValues }>;

export type DefensiveBonuses = Record<string, BonusValues>;

interface PlayerArsenal {
    selectedWeapons: string[];
    selectedSpells: string[];
    offensiveBonuses: OffensiveBonuses;
    defensiveBonuses: DefensiveBonuses;
}

export type ArsenalControls = ReturnType<typeof useArsenal>;

const LAST_PLAYER_KEY = "battleCalculatorUI";
const noBonus: BonusValues = { circumstance: 0, item: 0, status: 0 };
const BLANK_ARSENAL: PlayerArsenal = {
    selectedWeapons: [],
    selectedSpells: [],
    offensiveBonuses: { weapon: { attack: noBonus, damage: noBonus }, dc: { attack: noBonus, damage: noBonus } },
    defensiveBonuses: { ac: noBonus, fortitude: noBonus, reflex: noBonus, will: noBonus },
};

const savedArsenal = (playerID: string) => ({ ...BLANK_ARSENAL, ...readBattleSession()[playerID] }) as PlayerArsenal;

function lastPlayerID() {
    try { return JSON.parse(localStorage.getItem(LAST_PLAYER_KEY) || "{}").lastPlayerID; }
    catch { return null; }
}

function rememberPlayer(lastPlayerID: string) {
    try { localStorage.setItem(LAST_PLAYER_KEY, JSON.stringify({ lastPlayerID })); }
    catch { /* storage full or blocked */ }
}

function deselectActions(names: string[]) {
    const { action, setSelectedAction } = useBattleStore.getState();
    if (action.selected && names.includes(action.selected)) setSelectedAction("", "", "");
}

export function useArsenal(characters: PickerCharacter[]) {
    const [playerID, setPlayerID] = useState<string | null>(null);
    const [arsenal, setArsenal] = useState(BLANK_ARSENAL);
    const player = characters.find(c => c.id === playerID) ?? null;

    const open = (id: string) => { setPlayerID(id); setArsenal(savedArsenal(id)); };

    useEffect(() => {
        if (playerID) return;
        const last = characters.find(c => c.id === String(lastPlayerID()));
        if (last) { setPlayerID(last.id); setArsenal(savedArsenal(last.id)); }
    }, [characters, playerID]);

    useEffect(() => {
        if (playerID) writeBattleSession({ ...readBattleSession(), [playerID]: arsenal });
    }, [playerID, arsenal]);

    return {
        player, arsenal,
        choosePlayer: (id: string | null) => { if (id) { rememberPlayer(id); open(id); } },
        change: <Key extends keyof PlayerArsenal>(key: Key, value: PlayerArsenal[Key]) => setArsenal(a => ({ ...a, [key]: value })),
        toggle: (key: "selectedWeapons" | "selectedSpells", name: string) => {
            const removing = arsenal[key].includes(name);
            if (removing) deselectActions([name]);
            setArsenal(a => ({ ...a, [key]: removing ? a[key].filter(n => n !== name) : [...a[key], name] }));
        },
        reset: (key: keyof PlayerArsenal) => {
            const current = arsenal[key];
            if (Array.isArray(current)) deselectActions(current);
            setArsenal(a => ({ ...a, [key]: BLANK_ARSENAL[key] }));
        },
    };
}
