import type { Combatant } from "../../types/combatant.ts";

export function byId(combatants: Combatant[], id: string): Combatant {
    const found = combatants.find(c => c.id === id);
    if (!found) throw new Error(`No creature ${id} in this comparison`);
    return found;
}

export const swap = (combatants: Combatant[], changed: Combatant) => combatants.map(c => (c.id === changed.id ? changed : c));
