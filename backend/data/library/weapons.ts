import type { Trait } from "../../types/action.ts";
import type { WeaponGroup } from "../weaponGroups.ts";

export interface WeaponEntry {
    name: string;
    group: WeaponGroup;
    damage: string;
    damageType: string;
    traits: Trait[];
    description: string;
}

export const WEAPONS: readonly WeaponEntry[] = [
    {
        name: "Dagger", group: "knife", damage: "1d4", damageType: "Piercing",
        traits: [{ name: "agile" }, { name: "finesse" }, { name: "thrown" }, { name: "versatile", data: { damageType: "Slashing" } }],
        description: "Small and quick. Repeat attacks in a turn are more accurate, and it can be thrown.",
    },
    {
        name: "Shortsword", group: "sword", damage: "1d6", damageType: "Piercing",
        traits: [{ name: "agile" }, { name: "finesse" }, { name: "versatile", data: { damageType: "Slashing" } }],
        description: "A light blade for quick fighters. Repeat attacks in a turn are more accurate.",
    },
    {
        name: "Rapier", group: "sword", damage: "1d6", damageType: "Piercing",
        traits: [{ name: "deadly", data: { die: "d8" } }, { name: "disarm" }, { name: "finesse" }],
        description: "A slim duelling blade that deals extra damage on a critical hit.",
    },
    {
        name: "Longsword", group: "sword", damage: "1d8", damageType: "Slashing",
        traits: [{ name: "versatile", data: { damageType: "Piercing" } }],
        description: "A dependable one-handed sword that leaves a hand free for a shield.",
    },
    {
        name: "Greatsword", group: "sword", damage: "1d12", damageType: "Slashing",
        traits: [{ name: "versatile", data: { damageType: "Piercing" } }],
        description: "A huge two-handed sword that hits as hard as any common weapon.",
    },
    {
        name: "Maul", group: "hammer", damage: "1d12", damageType: "Bludgeoning",
        traits: [{ name: "shove" }],
        description: "A huge two-handed hammer. It crushes, which works well on foes that blades barely hurt.",
    },
    {
        name: "Staff", group: "club", damage: "1d4", damageType: "Bludgeoning",
        traits: [{ name: "two-hand", data: { die: "d8" } }],
        description: "A simple weapon most spellcasters can use. It hits harder when held in two hands.",
    },
    {
        name: "Shortbow", group: "bow", damage: "1d6", damageType: "Piercing",
        traits: [{ name: "deadly", data: { die: "d10" } }, { name: "ranged" }],
        description: "Attacks from a distance and deals extra damage on a critical hit.",
    },
];
