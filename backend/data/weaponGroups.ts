export const WEAPON_GROUPS = Object.freeze([
    "axe", "bomb", "bow", "brawling", "club", "crossbow", "dart",
    "firearm", "flail", "hammer", "knife", "pick",
    "polearm", "shield", "sling", "spear", "sword"
] as const);

export type WeaponGroup = (typeof WEAPON_GROUPS)[number];

//Bomb, bow, crossbow, dart, firearm, sling use Dexterity (dexHit) - bombs are thrown
export const RANGED_GROUPS: ReadonlySet<string> = Object.freeze(new Set<WeaponGroup>(["bomb", "bow", "crossbow", "dart", "firearm", "sling"]));
