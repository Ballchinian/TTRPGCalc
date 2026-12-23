export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha";

export type Save = "fortitude" | "reflex" | "will";

export type Skill =
    | "acrobatics" | "arcana" | "athletics" | "crafting" | "deception" | "diplomacy" | "intimidation" | "medicine"
    | "nature" | "occultism" | "performance" | "religion" | "society" | "stealth" | "survival" | "thievery";

export type Attribute = Ability | "ac" | "dc" | "hp" | "strHit" | "dexHit" | "intHit" | "speed" | "resilient";

export type StatName = Attribute | Save | Skill | "perception";

export interface CharacterStats {
    attributes?: Partial<Record<Attribute, number>>;
    saves?: Partial<Record<Save, number>>;
    skills?: Partial<Record<Skill, number>>;
    perception?: number;
}

export interface CombatStats extends CharacterStats {
    currentHealth: number;
    maxHealth?: number;
    tempHP?: number;
}
