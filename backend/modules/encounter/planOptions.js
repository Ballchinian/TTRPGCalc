/*
    What a plan line may legally carry, for one actor in one state.

    This is why the plan editor never grows its own idea of the rules. Everything it offers comes from
    here, and here is the same legality.js the loop fires against, so a line the editor lets you author
    is a line the simulator will take. The alternative is a third copy of the rules beside the two
    classFeatures files, drifting the same way, except that its drift shows up as a distribution that
    is quietly wrong rather than as a visible bug.

    An action the actor cannot take right now comes back all the same, marked `legal: false` with the
    reason on it. That is the pattern the spent flourish already set: show the option, keep it
    unpickable, say why. An editor that hides what it refuses cannot explain itself, and "why can I not
    pick the Finisher" is the question the whole panache economy turns on.
*/

import { actionModules } from "../actions/actionModules/actionModules.js";
import { featureActions } from "../classFeatures/featureActions/featureActions.js";
import { getFeatureActions } from "../../data/classFeatures.js";
import { legalityOf } from "./legality.js";
import { questionsFor } from "./questions.js";

/*
    An actor the editor can post without sending a whole battle character: who they are from the sheet,
    and what is true of them at the point in the turn the line would fire. Everything absent takes the
    reading that refuses nothing, so an editor that sends no state still gets a usable list.
*/
export function actorFrom(character, state = {}) {
    return {
        id: character?._id?.toString() ?? character?.id ?? "actor",
        name: character?.characterName ?? character?.name ?? "actor",
        level: character?.level,
        classOption: character?.classOption ?? null,
        critSpec: state.critSpec ?? false,
        resources: state.resources ?? null,
        stats: { currentHealth: state.currentHealth ?? 1, maxHealth: 1 },
        effects: Array.isArray(state.effects) ? state.effects : [],
        spentRiders: Array.isArray(state.spentRiders) ? state.spentRiders : [],
        mapAttacks: Number.isFinite(state.mapAttacks) ? state.mapAttacks : 0,
        actionsRemaining: Array.isArray(state.actionsRemaining) ? state.actionsRemaining : [true, true, true],
    };
}

function describeAction(actor, name, type, module) {
    const verdict = legalityOf({
        actor,
        action: { name, type },
        weapon: type === "weapon" ? module : null,
        module: type === "weapon" ? null : module,
    });
    return {
        name,
        type,
        legal: verdict.ok,
        ...(verdict.ok ? { cost: verdict.cost } : { code: verdict.code, reason: verdict.reason }),
        questions: questionsFor(module, actor),
    };
}

export function buildPlanOptions({ character, state = {}, ownedActions = [] }) {
    const actor = actorFrom(character, state);

    const weapons = ownedActions.filter(a => a.category === "weapon")
        .map(w => describeAction(actor, w.name, "weapon", w));
    const spells = ownedActions.filter(a => a.category === "spell")
        .map(s => describeAction(actor, s.name, "spell", s));

    /*
        The global actions everyone has, then the ones this character's class grants. The class list
        already contains the global bravado actions (Demoralize for a braggart), so it is deduped
        against them rather than offered twice.
    */
    const globalNames = Object.keys(actionModules);
    const featureNames = getFeatureActions(character?.classOption).filter(n => !globalNames.includes(n));
    const globals = [...globalNames, ...featureNames].map(name => {
        const module = actionModules[name] ?? featureActions[name];
        if (!module) return null;
        //_feature tells legality to check the class grants it; a global action is open to anyone
        const tagged = featureNames.includes(name) ? { ...module, _feature: true } : module;
        return describeAction(actor, name, "global_action", tagged);
    }).filter(Boolean);

    return {
        actor: { id: actor.id, name: actor.name, classOption: actor.classOption },
        actions: [...weapons, ...spells, ...globals],
    };
}
