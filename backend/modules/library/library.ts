import { SPELLS } from "../../data/library/spells.ts";
import { WEAPONS, type WeaponEntry } from "../../data/library/weapons.ts";
import { traitModules } from "../actions/traitModules/traitModules.ts";
import { weaponAction } from "../actions/weaponAction.ts";
import { parseDiceString, type Dice } from "../../utility/diceUtils.ts";
import type { ActionModule, Trait } from "../../types/action.ts";

export interface LibraryAction extends ActionModule {
    _id: string;
    category: "weapon" | "spell";
    actionCost: number;
    traits: Trait[];
    tradition?: string[];
    description: string;
}

interface Items<Item> {
    weapons?: Item[];
    spells?: Item[];
}

interface Runes {
    prefix?: string;
    potency?: number;
    striking?: number;
    note?: string;
}

const ID_PREFIX = "library:";

export const isLibraryId = (id: string) => id.startsWith(ID_PREFIX);

const MAGIC: Runes = {
    prefix: "+1 Striking ", potency: 1, striking: 1,
    note: "Magic: hits more often and rolls one more damage die. Most characters have one by level 4.",
};

const labelled = ({ name, data }: Trait): Trait => ({
    name,
    label: traitModules[name]?.label ?? name.charAt(0).toUpperCase() + name.slice(1),
    ...(data && { data }),
});

const entry = <Action extends ActionModule>(action: Action, actionCost: number, description: string) => ({
    ...action,
    _id: `${ID_PREFIX}${action.name}`,
    traits: (action.traits ?? []).map(labelled),
    actionCost,
    description,
});

function weaponEntry({ name, damage, traits, description, ...weapon }: WeaponEntry, { prefix = "", potency = 0, striking = 0, note }: Runes = {}): LibraryAction {
    const sheet = { ...weapon, name: `${prefix}${name}`, potency, striking, traits: [{ name: "attack" }, ...traits], number: parseDiceString(damage) as Dice };
    return { ...entry(weaponAction(sheet), 1, note ?? description), category: "weapon" };
}

export const library: { weapons: LibraryAction[]; spells: LibraryAction[] } = {
    weapons: [...WEAPONS.map(weapon => weaponEntry(weapon)), ...WEAPONS.map(weapon => weaponEntry(weapon, MAGIC))],
    spells: SPELLS.map(spell => ({ ...entry(spell, spell.actionCost, spell.description), category: "spell" })),
};

const byId = new Map([...library.weapons, ...library.spells].map(item => [item._id, item]));

export const libraryAction = (id: unknown): LibraryAction | null => (typeof id === "string" ? byId.get(id) ?? null : null);

//A player's own item hides the ready-made one of the same name, because the simulator finds items by name
function ownFirst<Item extends { name: string }>(own: Item[] = [], shared: LibraryAction[]) {
    const names = new Set(own.map(item => item.name));
    return [...own, ...shared.filter(item => !names.has(item.name))];
}

export const withLibrary = <Item extends { name: string }>({ weapons, spells }: Items<Item>) => ({
    weapons: ownFirst(weapons, library.weapons),
    spells: ownFirst(spells, library.spells),
});
