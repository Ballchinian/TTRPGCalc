/*
    Damage categories a creature can be immune to, offered alongside the damage types in the
    immunity picker only. They are not damage types: nothing may be built to deal "precision"
    as a type, and PF2e has no resistance to one, only immunity. The resolver matches them on
    the damage instance's `category` rather than its damageType (see applyDamageModifiers).
*/
export const IMMUNITY_ONLY_TYPES = Object.freeze(["Precision"]);
