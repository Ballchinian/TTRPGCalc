//The text parseDmgDie reads back into the same dice
export default function dmgDieToString(dmgDie) {
    if (!dmgDie) return "";
    const { numRolled, diceRolled, modifier, bonusDice } = dmgDie;
    const bonusStr = bonusDice ? `+${bonusDice.numRolled}d${bonusDice.diceRolled}` : "";
    const mod = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : "";
    return `${numRolled}d${diceRolled}${bonusStr}${mod}`;
}
