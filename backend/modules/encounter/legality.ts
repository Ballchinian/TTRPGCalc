//What an action costs, and the checks and choices that come with taking it

import { getStrikeRider, weaponMatchesFilter } from "../../data/classFeatures.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { canAfford, type CastCost } from "../../utility/resources.ts";
import type { ActionModule } from "../../types/action.ts";
import type { RiderOption, StrikeRider } from "../../types/classFeature.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { TraitFlatCheck } from "../../types/effect.ts";

type MaybeCombatant = Combatant | null | undefined;

/*
    The per-turn ledger a once-per-turn trait is recorded in. spentRiders already holds the rider ids a
    landed Strike has used up and is cleared at the start of a turn, so a trait rides along in the same
    list under a prefix no rider id can collide with.
*/
export const traitSpendKey = (trait: string) => `trait:${trait}`;

//Why a shown option cannot be picked, for the modal to say out loud rather than silently drop it
export const spentReasonFor = (option: Pick<RiderOption, "oncePerTurnTrait">, actor: MaybeCombatant) =>
    option.oncePerTurnTrait && (actor?.spentRiders ?? []).includes(traitSpendKey(option.oncePerTurnTrait))
        ? `already taken this turn: one ${option.oncePerTurnTrait} action per turn`
        : null;

export const actionsLeft = (combatant: MaybeCombatant) => (combatant?.actionsRemaining ?? []).filter(Boolean).length;

export const canSpendActions = (combatant: MaybeCombatant, cost: number) => actionsLeft(combatant) >= cost;

//True when the actor can pay for the cast, which an untracked pool always is
export const canAffordCast = (combatant: MaybeCombatant, cost: CastCost | null) => !cost || canAfford(combatant?.resources, cost);

export const isOutOfFight = (combatant: MaybeCombatant) => (combatant?.stats?.currentHealth ?? 1) <= 0;

/*
    The rider only when the actor can actually make a choice with it: the weapon qualifies and at least
    two options are open. An option is open when it has no requiresCondition or the actor is carrying
    it. Without panache the only option left is the plain Strike, so there is nothing to choose and no
    prompt is raised.

    An option already spent this turn stays in the list, greyed with its reason: dropping it would
    answer "where did Vicious Swing go" with nothing at all.
*/
export function eligibleStrikeRider(actor: MaybeCombatant, weapon: ActionModule | null | undefined): StrikeRider | null {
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

interface ActionCosts {
    riderOption?: Pick<RiderOption, "actionCost"> | null;
    weapon?: Pick<ActionModule, "actionCost"> | null;
    module?: Pick<ActionModule, "actionCost"> | null;
}

/*
    What one action costs the turn. A rider can replace the Strike's cost with its own: Vicious Swing
    is a two-action activity that contains the Strike, so it is 2 rather than 1 + 2. A reaction costs
    none of the three, which is true until there is a reaction budget to charge it to.
*/
export function actionCostOf({ riderOption = null, weapon = null, module = null }: ActionCosts = {}): number {
    if (riderOption?.actionCost != null) return riderOption.actionCost;
    if (module?.actionCost === "reaction") return 0;
    if (typeof module?.actionCost === "number") return module.actionCost;
    if (typeof weapon?.actionCost === "number") return weapon.actionCost;
    return 1;
}

/*
    Two traits are implied rather than listed on the action: "spell" for anything cast, so stupefied
    can disrupt it, and "attack" for weapons, whose attack trait is required and so never worth
    storing. Without these a dazzled fighter would swing with no flat check at all.
*/
function traitsForAction(actionType: string, traitNames: string[] | undefined) {
    const traits = new Set(traitNames ?? []);
    if (actionType === "spell") { traits.add("manipulate"); traits.add("spell"); }
    if (actionType === "weapon") traits.add("attack");
    return traits;
}

//DC of a condition's flat check. perValue scales it with the condition level (stupefied is 5 + value).
export const flatCheckDC = (traitFlatCheck: Partial<TraitFlatCheck>, value: number | undefined) =>
    (traitFlatCheck.dc ?? 0) + (traitFlatCheck.perValue ?? 0) * (value ?? 0);

/*
    The checks the actor's own conditions force on this action: grabbed puts a DC 5 on a manipulate
    action, and failing it costs the action.
*/
export function gatingFlatChecks(actor: MaybeCombatant, actionType: string, traitNames?: string[]) {
    if (!actor?.effects?.length) return [];
    const traits = traitsForAction(actionType, traitNames);
    const checks: { source: string; dc: number; trait: string }[] = [];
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
export function targetFlatChecks(targets: Combatant[] | undefined, attackerId: string | null = null) {
    return (targets ?? []).flatMap(t => {
        //Several can apply at once (concealed in fog and hidden in it); only the hardest is rolled
        const worst = (t.effects ?? []).reduce<{ source: string; dc: number } | null>((best, e) => {
            const fc = effectModules[e.slug?.toLowerCase()]?.targetFlatCheck;
            if (!fc) return best;
            if (e.against && !(attackerId && e.against.includes(attackerId))) return best;
            const dc = flatCheckDC(fc, e.value);
            return !best || dc > best.dc ? { source: e.slug, dc } : best;
        }, null);
        return worst ? [{ id: t.id, side: t.side, name: t.name, source: worst.source, dc: worst.dc }] : [];
    });
}
