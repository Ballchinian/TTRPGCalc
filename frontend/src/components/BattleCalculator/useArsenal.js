import { useEffect, useState } from "react";
import { useBattleStore } from "../../store/battleStore";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";

const LAST_PLAYER_KEY = "battleCalculatorUI";
const noBonus = { circumstance: 0, item: 0, status: 0 };
const BLANK_ARSENAL = {
    selectedWeapons: [],
    selectedSpells: [],
    offensiveBonuses: { weapon: { attack: noBonus, damage: noBonus }, dc: { attack: noBonus, damage: noBonus } },
    defensiveBonuses: { ac: noBonus, fortitude: noBonus, reflex: noBonus, will: noBonus },
};

const savedArsenal = (playerID) => ({ ...BLANK_ARSENAL, ...readBattleSession()[playerID] });

function lastPlayerID() {
    try { return JSON.parse(localStorage.getItem(LAST_PLAYER_KEY) || "{}").lastPlayerID; }
    catch { return null; }
}

function rememberPlayer(lastPlayerID) {
    try { localStorage.setItem(LAST_PLAYER_KEY, JSON.stringify({ lastPlayerID })); }
    catch { /* storage full or blocked */ }
}

function deselectActions(names) {
    const { action, setSelectedAction } = useBattleStore.getState();
    if (action.selected && names.includes(action.selected)) setSelectedAction("", "", "");
}

export function useArsenal(characters) {
    const [playerID, setPlayerID] = useState(null);
    const [arsenal, setArsenal] = useState(BLANK_ARSENAL);
    const player = characters.find(c => c.id === playerID) ?? null;

    const open = (id) => { setPlayerID(id); setArsenal(savedArsenal(id)); };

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
        choosePlayer: (id) => { rememberPlayer(id); open(id); },
        change: (key, value) => setArsenal(a => ({ ...a, [key]: value })),
        toggle: (key, name) => {
            const removing = arsenal[key].includes(name);
            if (removing) deselectActions([name]);
            setArsenal(a => ({ ...a, [key]: removing ? a[key].filter(n => n !== name) : [...a[key], name] }));
        },
        reset: (key) => {
            if (Array.isArray(arsenal[key])) deselectActions(arsenal[key]);
            setArsenal(a => ({ ...a, [key]: BLANK_ARSENAL[key] }));
        },
    };
}
