import { exactAvgOfDice, diceFormat, type Dice } from "../../utility/diceUtils.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import type { ActionEffect, AmountEffect, ConditionEffect, DamageEffect, DamageModifier } from "../../types/action.ts";
import type { DiceMode } from "../../types/resolution.ts";

//One stretch of a log line, with whatever its popover needs
export type LogPart =
    | { type: "text"; text: string }
    | { type: "damage" | "healing"; text: string; tooltip: string }
    | {
        type: "typedDamage"; text: string; value: string; damageType: string; persistent: boolean; suffix: string;
        modifiers: DamageModifier[]; tooltip?: string;
    }
    | { type: "condition"; name: string; suffix: string; description: string };

interface Telling {
    diceMode: DiceMode;
    actorName?: string | null;
    //How likely the outcome was that averaged mode took its conditions from
    chance?: number | null;
}

const withOneDecimal = (value: number) => String(Math.round(value * 10) / 10);

//`note` names a multiplier that is a weighting by chance rather than a doubling
function averageTooltip(number: Dice, multiplier: number, applied: number | undefined, note = ""): string {
    const scaled = exactAvgOfDice(number, multiplier);
    const scaling = multiplier === 1 ? "" : ` *${Math.round(multiplier * 100) / 100}${note} = ${withOneDecimal(scaled)}`;
    const landed = applied !== undefined && applied !== scaled ? `, ${applied} applied` : "";
    return `${diceFormat(number)} avg ${withOneDecimal(exactAvgOfDice(number, 1))}${scaling}${landed}`;
}

function rolledTooltip({ _diceRolls: rolls, _bonusRolls: bonusRolls = [], _diceModifier: modifier = 0, _diceMultiplier: multiplier = 1 }: AmountEffect) {
    if (!rolls) return undefined;
    const sum = [...rolls, ...bonusRolls].reduce((total, roll) => total + roll, modifier);
    const bonus = bonusRolls.length ? ` + [${bonusRolls.join(", ")}]` : "";
    const flat = modifier !== 0 ? ` ${modifier > 0 ? "+" : ""}${modifier}` : "";
    const scaling = multiplier !== 1 ? ` *${multiplier}` : "";
    return `[${rolls.join(", ")}]${bonus}${flat}${scaling} = ${Math.max(0, Math.floor(sum * multiplier))}`;
}

function damagePart(effect: DamageEffect, value: string, tooltip: string | undefined): LogPart {
    const { damageType, category, _damageModifiers: modifiers = [] } = effect;
    if (damageType) {
        return {
            type: "typedDamage", text: `${value} (${damageType}) dmg`, value, damageType,
            persistent: category === "persistent", suffix: " dmg", modifiers, tooltip,
        };
    }
    return tooltip ? { type: "damage", text: `${value} dmg`, tooltip } : { type: "text", text: `${value} dmg` };
}

const healingPart = (value: string, tooltip: string | undefined): LogPart =>
    (tooltip ? { type: "healing", text: `${value} heal`, tooltip } : { type: "text", text: `${value} heal` });

const conditionPart = ({ condition }: ConditionEffect, suffix: string): LogPart => ({
    type: "condition", name: condition, suffix,
    description: effectModules[condition.toLowerCase()]?.description ?? `${condition} condition`,
});

const levelOf = ({ adjustBy }: ConditionEffect) => (adjustBy && adjustBy > 0 ? ` (${adjustBy})` : "");

const landedAmount = (effect: AmountEffect) => (effect.type === "damage" ? effect._rawDamage : effect._rawHealing);

const estimate = (effect: AmountEffect, multiplier: number) => {
    const exact = effect.type === "damage" ? effect._rawDamageExact : effect._rawHealingExact;
    return `~${withOneDecimal(exact ?? exactAvgOfDice(effect.number, multiplier))}`;
};

const amountPart = (effect: AmountEffect, value: string, tooltip: string | undefined) =>
    (effect.type === "damage" ? damagePart(effect, value, tooltip) : healingPart(value, tooltip));

function toldAmount(effect: AmountEffect, diceMode: DiceMode): LogPart {
    if (diceMode === "avg") {
        const multiplier = effect.avgMultiplier ?? 1;
        return amountPart(effect, estimate(effect, multiplier), averageTooltip(effect.number, multiplier, landedAmount(effect), " across outcomes"));
    }
    const scaling = effect.multiplier && effect.multiplier !== 1 ? ` *${effect.multiplier}` : "";
    return amountPart(effect, `${diceFormat(effect.number)}${scaling}`, rolledTooltip(effect));
}

//What an action did, for the line of the log that reports it
export function appliedParts(effects: ActionEffect[], { diceMode, actorName = null, chance = null }: Telling): LogPart[] {
    const odds = chance === null ? "" : ` (${chance}% chance)`;
    return effects.flatMap((effect): LogPart[] => {
        switch (effect.type) {
            case "damage":
            case "healing": return [toldAmount(effect, diceMode)];
            case "addCondition": {
                const how = effect.target === "activeActor" ? `gained by ${actorName ?? "self"}` : "applied";
                return [conditionPart(effect, `${levelOf(effect)} ${how}${odds}`)];
            }
            case "removeCondition": return [conditionPart(effect, ` removed${odds}`)];
            default: return [];
        }
    });
}

//What an outcome would do, for the list of every outcome
export const possibleParts = (effects: ActionEffect[]): LogPart[] => effects.flatMap((effect): LogPart[] => {
    switch (effect.type) {
        case "damage":
        case "healing": {
            const tooltip = averageTooltip(effect.number, effect._avgMultiplier ?? effect.multiplier ?? 1, landedAmount(effect));
            return [amountPart(effect, estimate(effect, effect.multiplier ?? 1), tooltip)];
        }
        case "addCondition": return [conditionPart(effect, `${levelOf(effect)} applied`)];
        case "removeCondition": return [conditionPart(effect, " removed")];
        default: return [];
    }
});

export function outcomeSummary(effects: ActionEffect[]): string {
    const listed = (type: ActionEffect["type"], tell: (effect: ActionEffect) => string) =>
        effects.filter(e => e.type === type).map(tell).join(", ");
    const amount = (effect: ActionEffect) => {
        if (effect.type !== "damage" && effect.type !== "healing") return "";
        const type = effect.type === "damage" && effect.damageType ? ` (${effect.damageType})` : "";
        return `${estimate(effect, effect.multiplier ?? 1)}${type} ${effect.type === "damage" ? "dmg" : "heal"}`;
    };
    const condition = (effect: ActionEffect) => ("condition" in effect
        ? `${effect.condition}${effect.type === "addCondition" ? levelOf(effect) : ""}`
        : "");
    const adds = listed("addCondition", condition), removes = listed("removeCondition", condition);
    const conditions = [adds && `applies ${adds}`, removes && `removes ${removes}`].filter(Boolean).join(", ");
    const damage = listed("damage", amount), healing = listed("healing", amount);
    return [conditions && `Condition: ${conditions}`, damage && `Damage: ${damage}`, healing && `Heal: ${healing}`]
        .filter(Boolean).join(". ") || "-";
}

export const withSeparators = (parts: LogPart[]) =>
    parts.flatMap((part, i): LogPart[] => (i > 0 ? [{ type: "text", text: ", " }, part] : [part]));

export const plainText = (parts: LogPart[]) =>
    parts.map(part => (part.type === "condition" ? `${part.name}${part.suffix}` : part.text)).join(", ");
