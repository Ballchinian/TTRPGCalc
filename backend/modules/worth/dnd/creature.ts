import type { Side } from "../../../types/condition.ts";
import type { Ability } from "../../../types/stats.ts";
import type { Creature } from "../outcomes.ts";
import type { Dice } from "./dice.ts";

export type Reach = "melee" | "ranged";

export type DndCondition = "paralyzed" | "blinded" | "prone" | "guiding bolt" | "bless";

export interface DndEffect {
    slug: DndCondition;
    holding: number;
    repeatsSave?: { ability: Ability; dc: number };
}

export interface DndWeapon {
    name: string;
    reach: Reach;
    toHit: number;
    dice: Dice[];
    modifier: number;
    graze?: number;
}

export interface StatBlock {
    name: string;
    level?: number;
    ac: number;
    hp: number;
    saves: Record<Ability, number>;
    humanoid: boolean;
    attacksPerTurn: number;
    critOn?: number;
    weapons: DndWeapon[];
    spells: string[];
    casting?: { dc: number; toHit: number; highestSlot?: number; halfCantrips?: boolean };
    shoveDC?: number;
}

export interface DndCreature extends Omit<StatBlock, "hp">, Creature {
    name: string;
    effects: DndEffect[];
    attacksLeft?: number;
}

export function joinFight({ hp, ...block }: StatBlock, { id, side, name = block.name }: { id: string; side: Side; name?: string }): DndCreature {
    return { ...block, id, side, name, effects: [], stats: { currentHealth: hp } };
}
