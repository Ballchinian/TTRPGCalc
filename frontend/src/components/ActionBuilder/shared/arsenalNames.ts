import { useBattleStore } from "../../../store/battleStore";
import { readBattleSession, writeBattleSession, type Arsenal } from "../../../utils/battleSession";
import type { ItemCategory } from "./useSavedActions";

const SESSION_KEYS = { weapon: "selectedWeapons", spell: "selectedSpells" } as const satisfies Record<ItemCategory, keyof Arsenal>;

function changeArsenals(category: ItemCategory, name: string, change: (names: string[]) => string[]) {
    const key = SESSION_KEYS[category];
    const session = readBattleSession();
    let changed = false;
    for (const arsenal of Object.values(session)) {
        const names = arsenal?.[key];
        if (!arsenal || !Array.isArray(names) || !names.includes(name)) continue;
        arsenal[key] = change(names);
        changed = true;
    }
    if (changed) writeBattleSession(session);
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
