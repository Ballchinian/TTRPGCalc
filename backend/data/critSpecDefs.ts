import type { ActionEffect, ActionModule, DamageEffect } from "../types/action.ts";
import type { WeaponGroup } from "./weaponGroups.ts";

type Weapon = Pick<ActionModule, "outcomes" | "potency" | "striking">;
type CritSpec = ActionEffect | ((weapon: Weapon) => ActionEffect) | null;

function primaryDmgEffect(dbAction: Weapon) {
    return dbAction.outcomes?.success?.effects?.find(e => e.type === "damage") ?? null;
}

//PF2e: this bleed gains the weapon's item bonus to attack rolls, which is its potency rune
const persistentBleed = (diceRolled: number) => (dbAction: Weapon): DamageEffect => ({
    type: "damage", number: { numRolled: 1, diceRolled, modifier: dbAction?.potency || 0 },
    damageType: "bleed", category: "persistent", multiplier: 1, _critSpec: true, target: "targetCharacters",
});

//null where the frontend prompts for a save or an adjacent target, or where the effect is splash or forced movement
const CRIT_SPEC_DEFS: Record<WeaponGroup, CritSpec> = {
    axe: null,
    bomb: null,
    bow: { type: "addCondition", condition: "immobilized", duration: { type: "manual" }, _critSpec: true, target: "targetCharacters" },
    brawling: null,
    club: null,
    crossbow: persistentBleed(8),
    dart: persistentBleed(6),
    firearm: null,
    flail: null,
    hammer: null,
    knife: persistentBleed(6),
    pick: (dbAction) => {
        //The striking rune's extra dice join the weapon's damage only after this runs, so they are counted here
        const primary = primaryDmgEffect(dbAction);
        const numRolled = (primary?.number?.numRolled ?? 1) + (dbAction?.striking || 0);
        const damageType = primary?.damageType ?? "piercing";
        return { type: "damage", number: { numRolled: 0, diceRolled: 1, modifier: numRolled * 2 }, multiplier: 1, damageType, _critSpec: true, target: "targetCharacters" };
    },
    polearm: null,
    shield: null,
    sling: null,
    //PF2e: both last "until the start of your next turn"
    spear: { type: "addCondition", condition: "clumsy", adjustBy: 1, duration: { type: "startOfNextTurn" }, _critSpec: true, target: "targetCharacters" },
    sword: { type: "addCondition", condition: "off-guard", duration: { type: "startOfNextTurn" }, _critSpec: true, target: "targetCharacters" },
};

export function getCritSpecEffect(group: string, dbAction: Weapon): ActionEffect | null {
    const def = CRIT_SPEC_DEFS[group as WeaponGroup];
    if (def == null) return null;
    return typeof def === "function" ? def(dbAction) : def;
}
