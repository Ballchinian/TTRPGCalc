export const DAMAGE_TYPES: readonly string[] = Object.freeze(["Negative", "Mental", "Fire", "Spirit", "Sonic", "Force", "Bleed", "Vitality", "Void", "Evil", "Cold", "Good", "Electricity", "Poison", "Acid", "Bludgeoning", "Piercing", "Slashing"]);
export const ELEMENTAL_DAMAGE_TYPES: readonly string[] = Object.freeze(["Fire", "Cold", "Electricity", "Acid", "Poison"]);

/*
    Categories a creature can be immune to, offered alongside the damage types in the immunity picker
    only. They are not damage types: nothing can be built to deal "precision" as a type, and PF2e has
    no resistance to one, only immunity. applyDamageModifiers matches them on the damage instance's
    `category` rather than its damageType, so the names here are the ones a category is tagged with.
*/
export const DAMAGE_CATEGORIES = Object.freeze(["Precision"]);
