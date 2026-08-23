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

export function makeCatalog({ weapons = [], spells = [] } = {}) {
    const byName = {
        weapon: new Map(weapons.map(w => [w.name, w])),
        spell: new Map(spells.map(s => [s.name, s])),
    };

    return {
        weapons: [...byName.weapon.values()],
        spells: [...byName.spell.values()],

        /*
            The module a line names, or null. A feature action is tagged `_feature` so legality knows to
            check the class grants it; a global action is open to anyone and carries no tag.
        */
        lookup(name, type, classOption = null) {
            if (type === "weapon" || type === "spell") return byName[type].get(name) ?? null;

            const global = actionModules[name];
            if (global) return global;

            const feature = featureActions[name];
            if (!feature) return null;
            //Tagged rather than checked here: whether the class has it is legality's question, not the
            //catalog's, and the catalog has no business refusing to name something that exists
            void classOption;
            return { ...feature, _feature: true };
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
