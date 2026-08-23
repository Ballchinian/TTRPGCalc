/*
    One answer to two questions: may this line be authored, and may this action be taken right now.

    They have to be one function. If the plan editor decides for itself what a step may carry, it is a
    third copy of the rules beside the two classFeatures files, and its drift shows up as a
    distribution that is quietly wrong rather than as a visible bug. So the editor renders whatever
    `POST /api/plans/options` offers, the loop fires whatever this says is legal, and there is nothing
    in between for the two to disagree about.

    Every refusal carries a code as well as a reason. The codes are the columns of the line table
    ("the Finisher was illegal on 31 of 1000 turns"), so the engine's vocabulary and the readout's are
    the same list rather than two lists that have to be kept in step.
*/

import { getStrikeRider, weaponMatchesFilter, actorHasFeatureAction } from "../../data/classFeatures.js";
import { effectModules } from "../effects/effectModules/effectModules.js";
import { buildTraitProfile } from "../actions/traitModules/traitModules.js";
import { canAfford, castCost, costLabel } from "../../utility/resources.js";

//Reasons a line does not fire. Also the buckets the line table counts into.
export const REFUSAL = Object.freeze({
    NO_ACTION: "noAction",                   //the class does not have it at all
    NO_SUCH_ACTION: "noSuchAction",          //the name resolves to nothing in the catalog
    NOT_ENOUGH_ACTIONS: "notEnoughActions",
    MISSING_RESOURCE: "missingResource",     //no slot, no focus point
    RIDER_UNAVAILABLE: "riderUnavailable",   //the condition it needs is not up, or the weapon does not qualify
    TRAIT_SPENT: "traitSpent",               //one flourish a turn, and it has gone
    NO_LEGAL_TARGET: "noLegalTarget",
    OUT_OF_FIGHT: "outOfFight",
});

const refuse = (code, reason) => ({ ok: false, code, reason });

/*
    The per-turn ledger a once-per-turn trait is recorded in. spentRiders already holds the rider ids a
    landed Strike has used up and is cleared at the start of a turn, so a trait rides along in the same
    list under a prefix no rider id can collide with.
*/
export const traitSpendKey = (trait) => `trait:${trait}`;

//Why a shown option cannot be picked, for the modal to say out loud rather than silently drop it
export const spentReasonFor = (option, actor) =>
    option.oncePerTurnTrait && (actor?.spentRiders ?? []).includes(traitSpendKey(option.oncePerTurnTrait))
        ? `already taken this turn: one ${option.oncePerTurnTrait} action per turn`
        : null;

export const actionsLeft = (combatant) => (combatant?.actionsRemaining ?? []).filter(Boolean).length;

export const canSpendActions = (combatant, cost) => actionsLeft(combatant) >= cost;

//True when the actor can pay for the cast, which an untracked pool always is
export const canAffordCast = (combatant, cost) => !cost || canAfford(combatant?.resources, cost);

export const isOutOfFight = (combatant) => (combatant?.stats?.currentHealth ?? 1) <= 0;

/*
    The rider only when the actor can actually make a choice with it: the weapon qualifies and at least
    two options are open. An option is open when it has no requiresCondition or the actor is carrying
    it. Without panache the only option left is the plain Strike, so there is nothing to choose and no
    prompt is raised.

    An option already spent this turn stays in the list, greyed with its reason: dropping it would
    answer "where did Vicious Swing go" with nothing at all.
*/
export function eligibleStrikeRider(actor, weapon) {
    const rider = getStrikeRider(actor?.classOption);
    if (!rider || !weapon) return null;
    if (!weaponMatchesFilter(rider, weapon)) return null;
    //A two-action Strike can only be the opening one, so later swings are not asked about
    if (rider.onlyFirstAttack && (actor?.mapAttacks ?? 0) > 0) return null;
    const carried = (actor?.effects ?? []).map(e => e.slug);
    const available = rider.options
        .filter(o => !o.requiresCondition || carried.includes(o.requiresCondition))
        .map(o => {
            const spentReason = spentReasonFor(o, actor);
            return spentReason ? { ...o, spentReason } : o;
        });
    if (available.length < 2) return null;
    return { ...rider, options: available };
}

/*
    What one action costs the turn. A rider can replace the Strike's cost with its own: Vicious Swing
    is a two-action activity that contains the Strike, so it is 2 rather than 1 + 2. A reaction costs
    none of the three, which is true until there is a reaction budget to charge it to (planMode 10).
*/
export function actionCostOf({ riderOption = null, weapon = null, module = null } = {}) {
    if (riderOption?.actionCost != null) return riderOption.actionCost;
    if (module?.actionCost === "reaction") return 0;
    if (typeof module?.actionCost === "number") return module.actionCost;
    if (typeof weapon?.actionCost === "number") return weapon.actionCost;
    return 1;
}

//--- the flat checks, which gate an action rather than answer a question about it ---

/*
    Two traits are implied rather than listed on the action: "spell" for anything cast, so stupefied
    can disrupt it, and "attack" for weapons, whose attack trait is required and so never worth
    storing. Without these a dazzled fighter would swing with no flat check at all.
*/
function traitsForAction(actionType, traitNames) {
    const traits = new Set(traitNames ?? []);
    if (actionType === "spell") { traits.add("manipulate"); traits.add("spell"); }
    if (actionType === "weapon") traits.add("attack");
    return traits;
}

//DC of a condition's flat check. perValue scales it with the condition level (stupefied is 5 + value).
export const flatCheckDC = (traitFlatCheck, value) =>
    (traitFlatCheck.dc ?? 0) + (traitFlatCheck.perValue ?? 0) * (value ?? 0);

/*
    The checks the actor's own conditions force on this action: grabbed puts a DC 5 on a manipulate
    action, and failing it costs the action. Read off the effect modules rather than a served copy of
    them, which is one fewer thing to hand the loop.
*/
export function gatingFlatChecks(actor, actionType, traitNames) {
    if (!actor?.effects?.length) return [];
    const traits = traitsForAction(actionType, traitNames);
    const checks = [];
    for (const e of actor.effects) {
        const fc = effectModules[e.slug?.toLowerCase()]?.traitFlatCheck;
        if (fc && traits.has(fc.trait)) checks.push({ source: e.slug, dc: flatCheckDC(fc, e.value), trait: fc.trait });
    }
    return checks;
}

/*
    The checks the targets force on whoever is shooting at them: concealed is DC 5, hidden and
    undetected DC 11. Per target rather than per action, and a failure costs that target rather than
    the whole action, so each is rolled and reported separately.

    A visibility condition can name who it hides the creature from; naming nobody hides it from
    everyone, which is what ticking the condition on its own means.
*/
export function targetFlatChecks(targets, attackerId = null) {
    return (targets ?? []).flatMap(t => {
        //Several can apply at once (concealed in fog and hidden in it); only the hardest is rolled
        const worst = (t.effects ?? []).reduce((best, e) => {
            const fc = effectModules[e.slug?.toLowerCase()]?.targetFlatCheck;
            if (!fc) return best;
            if (e.against && !e.against.includes(attackerId)) return best;
            const dc = flatCheckDC(fc, e.value);
            return !best || dc > best.dc ? { source: e.slug, dc } : best;
        }, null);
        return worst ? [{ id: t.id, side: t.side, name: t.name, source: worst.source, dc: worst.dc }] : [];
    });
}

//--- the one entry point ---

/*
    Whether this actor may take this action, now, with these answers. `weapon` and `module` are the
    resolved catalog entries, so nothing here reads the database or guesses at a name.

    Returns the cost and the resolved rider on success, because every caller needs them next and
    working them out twice is how the gate and the resolver come to disagree about what was picked.
*/
export function legalityOf({ actor, action, answers = {}, weapon = null, module = null, targets = null }) {
    if (isOutOfFight(actor)) return refuse(REFUSAL.OUT_OF_FIGHT, `${actor?.name ?? "the actor"} is out of the fight`);
    if (targets && targets.length === 0) return refuse(REFUSAL.NO_LEGAL_TARGET, "nothing left to aim at");

    if (action?.type === "weapon") {
        if (!weapon) return refuse(REFUSAL.NO_SUCH_ACTION, `no weapon called "${action.name}"`);
        let riderOption = null;
        /*
            A line stores the answer as the option's id, because answers[id] is generic and an editor
            has no reason to know the resolver's shape. The request body carries { optionId } because
            that is what resolveTurn has always sent. Both are read, so the gate cannot disagree with
            the resolver about what was picked.
        */
        const chosen = typeof answers.strikeRider === "string" ? answers.strikeRider : answers.strikeRider?.optionId;
        if (chosen) {
            const rider = eligibleStrikeRider(actor, weapon);
            riderOption = rider?.options.find(o => o.id === chosen) ?? null;
            if (!riderOption) {
                /*
                    No choice is on offer, so the Strike resolves plainly. An answer that would not
                    have changed it either way is left alone: a line saying "Strike, plainly" is still
                    a plain Strike when the class has no rider or the condition for it is gone. An
                    answer that would have changed it is refused rather than quietly dropped, because
                    a Finisher silently resolving as an ordinary Strike is the substitution this whole
                    design exists to prevent.
                */
                const declared = getStrikeRider(actor?.classOption)?.options.find(o => o.id === chosen);
                const wouldHaveChangedIt = !!declared?.damage || declared?.actionCost != null || declared?.mapCost != null;
                if (!declared || wouldHaveChangedIt) {
                    return refuse(REFUSAL.RIDER_UNAVAILABLE, `${chosen} is not available with this weapon right now`);
                }
            } else if (riderOption.spentReason) {
                return refuse(REFUSAL.TRAIT_SPENT, riderOption.spentReason);
            }
        }
        const cost = actionCostOf({ riderOption, weapon });
        if (!canSpendActions(actor, cost)) {
            return refuse(REFUSAL.NOT_ENOUGH_ACTIONS, cost > 1
                ? `${riderOption?.label ?? weapon.name} costs ${cost} actions, and there are not that many left`
                : "no actions left to spend");
        }
        return { ok: true, cost, riderOption };
    }

    if (action?.type === "spell") {
        if (!module) return refuse(REFUSAL.NO_SUCH_ACTION, `no spell called "${action.name}"`);
        const cost = actionCostOf({ module });
        if (!canSpendActions(actor, cost)) return refuse(REFUSAL.NOT_ENOUGH_ACTIONS, "no actions left to spend");
        const spend = castCost(module, answers.castRank);
        if (!canAffordCast(actor, spend)) return refuse(REFUSAL.MISSING_RESOURCE, `no ${costLabel(spend)} left to spend`);
        return { ok: true, cost, spend };
    }

    //A global or feature action, addressed by name
    if (!module) return refuse(REFUSAL.NO_SUCH_ACTION, `no action called "${action?.name}"`);
    if (module._feature && !actorHasFeatureAction(actor?.classOption, action.name)) {
        return refuse(REFUSAL.NO_ACTION, `${action.name} is not an action this character has`);
    }
    const cost = actionCostOf({ module });
    if (!canSpendActions(actor, cost)) return refuse(REFUSAL.NOT_ENOUGH_ACTIONS, "no actions left to spend");
    return { ok: true, cost };
}

//What a Strike is rolled at, for the trait-derived questions the registry asks about it
export const traitProfileOf = (weapon) => buildTraitProfile(weapon?.traits, weapon?.group);
