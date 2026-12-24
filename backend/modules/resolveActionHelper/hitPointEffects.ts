import { avgOfDice, exactAvgOfDice, sumOfDiceDetailed } from "../../utility/diceUtils.ts";
import { applyDamageToPools } from "../../utility/hpPools.ts";
import { createDamageBudget } from "./damageModifiers.ts";
import type { AmountEffect, DamageEffect, HealingEffect } from "../../types/action.ts";
import type { Combatant, Defences } from "../../types/combatant.ts";
import type { DiceMode } from "../../types/resolution.ts";

export interface DiceRolling {
    diceMode: DiceMode;
    rng: () => number;
}

const averageMultiplier = (effect: AmountEffect) => effect.avgMultiplier ?? effect.multiplier ?? 1;

//The dice stay on the effect for the log's tooltip
function rollDice(effect: AmountEffect, rng: () => number): number {
    const { rolls, bonusRolls, modifier, multiplier, total } = sumOfDiceDetailed(effect.number, effect.multiplier ?? 1, rng);
    effect._diceRolls = rolls;
    effect._bonusRolls = bonusRolls;
    effect._diceModifier = modifier;
    effect._diceMultiplier = multiplier;
    return total;
}

//Averages are fractional and hit points are not, so the running total is floored rather than each effect
function createWholeShares() {
    let exact = 0;
    let whole = 0;
    return (value: number) => {
        exact += value;
        const share = Math.max(0, Math.floor(exact) - whole);
        whole += share;
        return share;
    };
}

//One dealer covers one action against one target, because its damage effects share that target's resistances
export function createDamageDealer(defences: Defences, resistanceToAll: number, { diceMode, rng }: DiceRolling) {
    const budget = createDamageBudget(defences, resistanceToAll);
    const wholeShare = createWholeShares();
    return (char: Combatant, effect: DamageEffect): Combatant => {
        const rolled = diceMode === "luck";
        const amount = rolled ? rollDice(effect, rng) : exactAvgOfDice(effect.number, averageMultiplier(effect));
        const { value, mods } = budget(amount, effect.damageType, effect.category, effect._outcomeKey, effect._outcomeChance);
        effect._rawDamage = wholeShare(value);
        if (!rolled) effect._rawDamageExact = value;
        effect._damageModifiers = mods;
        return { ...char, stats: { ...char.stats, ...applyDamageToPools(char.stats, effect._rawDamage) } };
    };
}

export function heal(char: Combatant, effect: HealingEffect, { diceMode, rng }: DiceRolling): Combatant {
    if (diceMode === "luck") {
        effect._rawHealing = rollDice(effect, rng);
    } else {
        const multiplier = averageMultiplier(effect);
        effect._rawHealing = avgOfDice(effect.number, multiplier);
        effect._rawHealingExact = exactAvgOfDice(effect.number, multiplier);
    }
    const maxHealth = char.stats.maxHealth ?? char.stats.attributes?.hp ?? 0;
    const currentHealth = Math.min(maxHealth, Math.max(0, char.stats.currentHealth + effect._rawHealing));
    return { ...char, stats: { ...char.stats, currentHealth } };
}
