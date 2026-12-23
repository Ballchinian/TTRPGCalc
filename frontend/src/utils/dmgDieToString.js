export default function dmgDieToString(dmgDie) {
    if (!dmgDie) return "";
    const { numRolled, diceRolled, modifier, bonusDice } = dmgDie;
    const bonus = bonusDice ? `+${bonusDice.numRolled}d${bonusDice.diceRolled}` : "";
    return `${numRolled}d${diceRolled}${bonus}${modifierText(modifier)}`;
}

export function modifierText(modifier) {
    if (!modifier) return "";
    return modifier > 0 ? `+${modifier}` : `${modifier}`;
}
