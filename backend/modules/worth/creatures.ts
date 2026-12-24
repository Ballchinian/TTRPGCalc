import type { Creature } from "./outcomes.ts";

export function byId<Someone extends Creature>(combatants: Someone[], id: string): Someone {
    const found = combatants.find(c => c.id === id);
    if (!found) throw new Error(`No creature ${id} in this comparison`);
    return found;
}

export const swap = <Someone extends Creature>(combatants: Someone[], changed: Someone) => combatants.map(c => (c.id === changed.id ? changed : c));
