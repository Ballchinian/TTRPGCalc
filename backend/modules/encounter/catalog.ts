/*
    Resolving an action's name to the thing that resolves it.

    The catalog is built from weapons and spells the caller already holds, so nothing here reads the
    database.
*/

import { actionModules } from "../actions/actionModules/actionModules.ts";
import { featureActions } from "../classFeatures/featureActions/featureActions.ts";
import type { ActionModule, FeatureAction } from "../../types/action.ts";

export type CatalogAction = ActionModule | FeatureAction;
export type Catalog = ReturnType<typeof makeCatalog>;

/*
    A feature action is tagged `_feature` so whoever fires it knows to check the class grants it; a
    global action is open to anyone and carries no tag. Own keys only, because the name can come from a
    client and "constructor" is on every object.
*/
export function globalAction(name: string): CatalogAction | null {
    if (Object.hasOwn(actionModules, name)) return actionModules[name] ?? null;
    const granted = Object.hasOwn(featureActions, name) ? featureActions[name] : null;
    return granted ? { ...granted, _feature: true } : null;
}

export function makeCatalog({ weapons = [], spells = [] }: { weapons?: ActionModule[]; spells?: ActionModule[] } = {}) {
    const byName = {
        weapon: new Map(weapons.map(w => [w.name, w])),
        spell: new Map(spells.map(s => [s.name, s])),
    };

    return {
        weapons: [...byName.weapon.values()],
        spells: [...byName.spell.values()],

        //The module with this name, or null
        lookup(name: string, type: string): CatalogAction | null {
            return type === "weapon" || type === "spell" ? (byName[type].get(name) ?? null) : globalAction(name);
        },
    };
}
