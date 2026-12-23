import { getStrikeRider, weaponMatchesFilter } from "../../data/classFeatures.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { canAfford, type CastCost } from "../../utility/resources.ts";
import type { ActionModule } from "../../types/action.ts";
import type { RiderOption, StrikeRider } from "../../types/classFeature.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { TraitFlatCheck } from "../../types/effect.ts";

type MaybeCombatant = Combatant | null | undefined;

//Traits share spentRiders with the rider ids, so the prefix keeps the two apart
export const traitSpendKey = (trait: string) => `trait:${trait}`;

export const spentReasonFor = (option: Pick<RiderOption, "oncePerTurnTrait">, actor: MaybeCombatant) =>
    option.oncePerTurnTrait && (actor?.spentRiders ?? []).includes(traitSpendKey(option.oncePerTurnTrait))
        ? `already taken this turn: one ${option.oncePerTurnTrait} action per turn`
        : null;

export const actionsLeft = (combatant: MaybeCombatant) => (combatant?.actionsRemaining ?? []).filter(Boolean).length;

export const canSpendActions = (combatant: MaybeCombatant, cost: number) => actionsLeft(combatant) >= cost;

export const canAffordCast = (combatant: MaybeCombatant, cost: CastCost | null) => !cost || canAfford(combatant?.resources, cost);

export const isOutOfFight = (combatant: MaybeCombatant) => (combatant?.stats?.currentHealth ?? 1) <= 0;

//A spent option stays listed with its reason, so the player can see why it is not open
export function eligibleStrikeRider(actor: MaybeCombatant, weapon: ActionModule | null | undefined): StrikeRider | null {
    const rider = getStrikeRider(actor?.classOption);
    if (!rider || !weapon) return null;
    if (!weaponMatchesFilter(rider, weapon)) return null;
    //A two-action Strike can only be the opening one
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

//PF2e: a rider such as Vicious Swing contains the Strike, so its cost replaces the Strike's
export function actionCostOf({ riderOption = null, weapon = null, module = null }: ActionCosts = {}): number {
    if (riderOption?.actionCost != null) return riderOption.actionCost;
    if (module?.actionCost === "reaction") return 0;
    if (typeof module?.actionCost === "number") return module.actionCost;
    if (typeof weapon?.actionCost === "number") return weapon.actionCost;
    return 1;
}

//Every spell and weapon has these, so they are not stored on the action
function traitsForAction(actionType: string, traitNames: string[] | undefined) {
    const traits = new Set(traitNames ?? []);
    if (actionType === "spell") { traits.add("manipulate"); traits.add("spell"); }
    if (actionType === "weapon") traits.add("attack");
    return traits;
}

export const flatCheckDC = (traitFlatCheck: Partial<TraitFlatCheck>, value: number | undefined) =>
    (traitFlatCheck.dc ?? 0) + (traitFlatCheck.perValue ?? 0) * (value ?? 0);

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

export function targetFlatChecks(targets: Combatant[] | undefined, attackerId: string | null = null) {
    return (targets ?? []).flatMap(t => {
        //PF2e: only the hardest of several flat checks is rolled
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
