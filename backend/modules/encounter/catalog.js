/*
    Resolving an action's name to the thing that resolves it.

    A line addresses an action by name and type rather than by database id (planModeDesign D2), which
    is what lets one scenario be run with a swashbuckler in the slot and again with a fighter. The cost
    of that is a lookup, and this is it: one fetch of the requester's weapons and spells per run
    request, resolved in memory, instead of the `Action.findOne` the live path does per resolve.

    The same owner scope is kept, because the catalog is built from documents already fetched under it.
    Nothing here reads the database; the controller hands it what it found.
*/

import { actionModules } from "../actions/actionModules/actionModules.js";
import { featureActions } from "../classFeatures/featureActions/featureActions.js";
import { getFeatureActions } from "../../data/classFeatures.js";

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

        //The module a line names, or null
        lookup(name, type) {
            return type === "weapon" || type === "spell" ? (byName[type].get(name) ?? null) : globalAction(name);
        },

        //Every action name this character could put on a line, for the editor to list
        namesFor(classOption) {
            const globals = Object.keys(actionModules);
            const features = getFeatureActions(classOption).filter(n => !globals.includes(n));
            return {
                weapon: [...byName.weapon.keys()],
                spell: [...byName.spell.keys()],
                global_action: [...globals, ...features],
            };
        },
    };
}
