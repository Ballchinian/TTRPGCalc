import dmgDieToString from "../../../utils/dmgDieToString";
import parseDmgDie from "../../../utils/parseDmgDie";
import { weaponAction } from "../../../utils/weaponAction";

export const BLANK_WEAPON = {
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

export function weaponFromSaved({ name, group, potency, striking, traits, targetType, actionCost, outcomes }) {
    const damage = outcomes?.success?.effects?.[0];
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

export function weaponPayload({ dice, ...weapon }) {
    const { errors: diceErrors, ...number } = parseDmgDie(dice);
    const errors = { ...diceErrors, ...(!weapon.damageType && { damageType: "Damage type is required" }) };
    return { errors, payload: weaponAction({ ...weapon, number }) };
}
