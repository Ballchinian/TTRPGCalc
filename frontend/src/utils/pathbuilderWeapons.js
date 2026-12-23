import { RANGED_GROUPS } from "../data/weaponGroups";
import { runeRank } from "./runeRank";

const DAMAGE_TYPES = { b: "Bludgeoning", p: "Piercing", s: "Slashing" };
const DEFAULT_DIE = 4;
const MAX_POTENCY = 3;

const NAMES_BY_GROUP = {
    sword: ["longsword", "shortsword", "greatsword", "bastard sword", "rapier", "scimitar", "falchion", "dueling sword", "katana"],
    knife: ["dagger", "kukri", "main-gauche", "sai", "dogslicer"],
    axe: ["battleaxe", "battle axe", "hatchet", "greataxe", "dwarven waraxe"],
    club: ["club", "greatclub", "mace", "light mace", "morningstar", "sap"],
    hammer: ["warhammer", "light hammer", "maul"],
    spear: ["spear", "longspear", "shortspear", "trident"],
    polearm: ["glaive", "halberd", "guisarme", "naginata", "ranseur"],
    flail: ["flail", "spiked chain", "whip", "nunchaku"],
    pick: ["pick", "light pick", "greatpick"],
    brawling: ["fist", "gauntlet", "spiked gauntlet"],
    bow: ["longbow", "shortbow", "composite longbow", "composite shortbow"],
    crossbow: ["crossbow", "heavy crossbow", "hand crossbow", "repeating crossbow"],
    dart: ["dart", "javelin"],
    sling: ["sling", "halfling sling staff"],
};
const GROUP_BY_NAME = Object.fromEntries(
    Object.entries(NAMES_BY_GROUP).flatMap(([group, names]) => names.map(name => [name, group])),
);

const clean = (text) => String(text || "").trim().toLowerCase();

//Pathbuilder exports no weapon group, so it is guessed from the name and confirmed in the import dialog
const groupOf = (name) => GROUP_BY_NAME[clean(name)] ?? "";
const potencyOf = (weapon) => Math.max(0, Math.min(MAX_POTENCY, Number(weapon.pot) || 0));
const dieFaces = (die) => Number(String(die || "").match(/d(\d+)/i)?.[1] ?? DEFAULT_DIE);
const damageTypeOf = (code) => DAMAGE_TYPES[clean(code).split(/[/,]/)[0]] ?? "Slashing";

export const readWeapon = (weapon) => ({
    name: weapon.name || "Imported Weapon",
    group: groupOf(weapon.name),
    damageType: damageTypeOf(weapon.damageType),
    numRolled: 1,
    diceRolled: dieFaces(weapon.die),
    striking: runeRank(weapon.str, "striking"),
    potency: potencyOf(weapon),
    damageBonus: Number.isFinite(Number(weapon.damageBonus)) ? Number(weapon.damageBonus) : null,
});

//Pathbuilder's attack totals include the potency rune, which the engine adds again from the weapon
export function bestAttacks(weapons) {
    const best = { melee: null, ranged: null };
    weapons.filter(w => Number.isFinite(Number(w.attack))).forEach(weapon => {
        const kind = RANGED_GROUPS.has(groupOf(weapon.name)) ? "ranged" : "melee";
        const attack = Number(weapon.attack) - potencyOf(weapon);
        best[kind] = Math.max(best[kind] ?? attack, attack);
    });
    return best;
}
