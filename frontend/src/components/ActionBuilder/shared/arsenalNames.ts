import { useBattleStore } from "../../../store/battleStore";
import { readBattleSession, writeBattleSession, type Arsenal } from "../../../utils/battleSession";
import type { ItemCategory } from "./useSavedActions";

const SESSION_KEYS = { weapon: "selectedWeapons", spell: "selectedSpells" } as const satisfies Record<ItemCategory, keyof Arsenal>;

function changeArsenals(category: ItemCategory, name: string, change: (names: string[]) => string[]) {
    const key = SESSION_KEYS[category];
    writeBattleSession(Object.fromEntries(Object.entries(readBattleSession()).map(([id, arsenal]) => {
        const names = arsenal?.[key];
        return [id, Array.isArray(names) && names.includes(name) ? { ...arsenal, [key]: change(names) } : arsenal];
    })));
}

export function removeFromArsenals(category: ItemCategory, name: string) {
    changeArsenals(category, name, names => names.filter(n => n !== name));
    const { action, setSelectedAction } = useBattleStore.getState();
    if (action.selected === name) setSelectedAction("", "", "");
}

export function renameInArsenals(category: ItemCategory, name: string, newName: string) {
    changeArsenals(category, name, names => names.map(n => (n === name ? newName : n)));
    useBattleStore.setState(({ action }) => (action.selected === name ? { action: { ...action, selected: newName } } : {}));
}
