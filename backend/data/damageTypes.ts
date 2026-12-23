export const DAMAGE_TYPES: readonly string[] = Object.freeze(["Negative", "Mental", "Fire", "Spirit", "Sonic", "Force", "Bleed", "Vitality", "Void", "Evil", "Cold", "Good", "Electricity", "Poison", "Acid", "Bludgeoning", "Piercing", "Slashing"]);
export const ELEMENTAL_DAMAGE_TYPES: readonly string[] = Object.freeze(["Fire", "Cold", "Electricity", "Acid", "Poison"]);

//PF2e has immunity to precision but no resistance to it, and nothing deals it as a damage type
export const DAMAGE_CATEGORIES = Object.freeze(["Precision"]);
