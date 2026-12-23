export const WEAPON_GROUPS = Object.freeze([
    "axe", "bomb", "bow", "brawling", "club", "crossbow", "dart",
    "firearm", "flail", "hammer", "knife", "pick",
    "polearm", "shield", "sling", "spear", "sword"
] as const);

export type WeaponGroup = (typeof WEAPON_GROUPS)[number];

export const RANGED_GROUPS: ReadonlySet<string> = Object.freeze(new Set<WeaponGroup>(["bomb", "bow", "crossbow", "dart", "firearm", "sling"]));
