import { modifierText } from "../../../utils/dmgDieToString";

const dice = ({ numRolled, diceRolled, modifier }) => `${numRolled}d${diceRolled}${modifierText(modifier)}`;

function damageText({ number, damageType, category, multiplier }) {
    if (!number) return "Damage: (invalid)";
    const persistent = category === "persistent" ? " (Persistent)" : "";
    const scale = multiplier != null && multiplier !== 1 ? ` *${multiplier}` : "";
    return `Damage: ${dice(number)} (${damageType ?? "unknown"})${persistent}${scale}`;
}

const conditionText = (verb, { condition, adjustBy }) =>
    `${verb} Condition: ${condition}${adjustBy !== 1 ? ` (${adjustBy})` : ""}`;

export function describeEffect(effect) {
    switch (effect.type) {
        case "damage": return damageText(effect);
        case "healing": return `Healing: ${effect.number ? dice(effect.number) : "(invalid)"}`;
        case "addCondition": return conditionText("Apply", effect);
        case "removeCondition": return conditionText("Remove", effect);
        default: return "Unknown Effect";
    }
}
