/*
    Resolving an action's name to the thing that resolves it.

    The catalog is built from weapons and spells the caller already holds, so nothing here reads the
    database.
*/

import { actionModules } from "../actions/actionModules/actionModules.js";
import { featureActions } from "../classFeatures/featureActions/featureActions.js";

/*
    A feature action is tagged `_feature` so whoever fires it knows to check the class grants it; a
    global action is open to anyone and carries no tag. Own keys only, because the name can come from a
    client and "constructor" is on every object.
*/
export function globalAction(name) {
    if (Object.hasOwn(actionModules, name)) return actionModules[name];
    return Object.hasOwn(featureActions, name) ? { ...featureActions[name], _feature: true } : null;
}

export function makeCatalog({ weapons = [], spells = [] } = {}) {
    const byName = {
        weapon: new Map(weapons.map(w => [w.name, w])),
        spell: new Map(spells.map(s => [s.name, s])),
    };

    return {
        weapons: [...byName.weapon.values()],
        spells: [...byName.spell.values()],

        //The module with this name, or null
        lookup(name, type) {
            return type === "weapon" || type === "spell" ? (byName[type].get(name) ?? null) : globalAction(name);
        },
    };
}
