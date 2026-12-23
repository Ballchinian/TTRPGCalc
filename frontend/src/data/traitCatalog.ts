export const TRAIT_CATALOG = [
    "attack", "agile", "finesse", "reach", "ranged", "thrown", "melee", "unarmed", "versatile",
    "forceful", "sweep", "trip", "shove", "disarm", "grapple", "nonlethal", "deadly", "fatal",
    "backstabber", "brutal", "parry", "twin", "two-hand", "volley", "propulsive", "modular",
    "manipulate", "concentrate", "move", "flourish", "stance", "press", "open", "rage", "emotion",
    "mental", "auditory", "visual", "linguistic", "fear", "death", "incapacitation", "fortune",
    "misfortune", "secret",
    "magical", "arcane", "divine", "occult", "primal", "cantrip", "focus", "spellshape", "subtle",
    "hex", "curse", "polymorph", "healing", "vitality", "void", "spirit", "summon", "teleportation",
    "fire", "cold", "electricity", "acid", "sonic", "force", "poison", "bleed", "light", "darkness",
    "holy", "unholy",
    "alchemist", "barbarian", "bard", "champion", "cleric", "druid", "fighter", "gunslinger",
    "investigator", "inventor", "kineticist", "magus", "monk", "oracle", "psychic", "ranger", "rogue",
    "sorcerer", "summoner", "swashbuckler", "thaumaturge", "witch", "wizard",
    "esoterica", "tattoo", "instrument", "critical-fusion", "precious", "sneak",
];

//No heavy or light: PF2e uses those for armour and shields, never for a weapon.
export const WEAPON_TRAITS: ReadonlySet<string> = new Set([
    "attack", "agile", "finesse", "reach", "ranged", "thrown", "melee", "unarmed", "versatile",
    "forceful", "sweep", "trip", "shove", "disarm", "grapple", "nonlethal", "deadly", "fatal",
    "fatal-aim", "backstabber", "brutal", "parry", "twin", "two-hand", "volley", "propulsive",
    "modular", "jousting", "keen", "critical-fusion", "sneak",
]);
