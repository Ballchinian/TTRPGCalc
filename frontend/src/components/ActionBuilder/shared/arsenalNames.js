import { useBattleStore } from "../../../store/battleStore";
import { readBattleSession, writeBattleSession } from "../../../utils/battleSession";

const SESSION_KEYS = { weapon: "selectedWeapons", spell: "selectedSpells" };

function changeArsenals(category, name, change) {
    const key = SESSION_KEYS[category];
    const session = readBattleSession();
    const holders = Object.values(session).filter(arsenal => Array.isArray(arsenal?.[key]) && arsenal[key].includes(name));
    for (const arsenal of holders) arsenal[key] = change(arsenal[key]);
    if (holders.length > 0) writeBattleSession(session);
}

export function removeFromArsenals(category, name) {
    changeArsenals(category, name, names => names.filter(n => n !== name));
    const { action, setSelectedAction } = useBattleStore.getState();
    if (action.selected === name) setSelectedAction("", "", "");
}

export function renameInArsenals(category, name, newName) {
    changeArsenals(category, name, names => names.map(n => (n === name ? newName : n)));
    useBattleStore.setState(({ action }) => (action.selected === name ? { action: { ...action, selected: newName } } : {}));
}
