import dmgDieToString from "../../../utils/dmgDieToString";
import parseDmgDie from "../../../utils/parseDmgDie";
import { weaponAction, type WeaponSheet } from "../../../../../backend/modules/actions/weaponAction.ts";
import type { SavedAction } from "../../../store/gameDataStore";
import type { FormErrors } from "../shared/useActionBuilder";
import type { ActionPayload } from "../shared/useSavedActions";

export type WeaponDraft = Omit<WeaponSheet, "number"> & { dice: string };

export const BLANK_WEAPON: WeaponDraft = {
    name: "",
    group: "",
    potency: 0,
    striking: 0,
    damageType: "",
    dice: "",
    traits: [{ name: "attack", label: "Attack", data: undefined }],
    targetType: "single",
    actionCost: 1,
};

export function weaponFromSaved({
    name, group, potency, striking, traits, targetType, actionCost, outcomes,
}: SavedAction): WeaponDraft {
    const effect = outcomes?.success?.effects?.[0];
    const damage = effect?.type === "damage" ? effect : undefined;
    return {
        name,
        group: group ?? "",
        potency: potency ?? 0,
        striking: striking ?? 0,
        traits: traits ?? [],
        targetType: targetType ?? "single",
        actionCost: actionCost ?? 1,
        damageType: damage?.damageType ?? "",
        dice: dmgDieToString(damage?.number),
    };
}

export function weaponPayload({ dice, ...weapon }: WeaponDraft): { errors: FormErrors; payload: ActionPayload | null } {
    const number = parseDmgDie(dice);
    const errors = { ...number.errors, ...(!weapon.damageType && { damageType: "Damage type is required" }) };
    return { errors, payload: number.errors ? null : weaponAction({ ...weapon, number }) };
}
