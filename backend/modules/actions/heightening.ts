/*
    Casting a spell above the rank it is written at. PF2e writes this two ways, "Heightened (+1)" for
    a step every rank and "Heightened (2nd)" style entries for a step every other rank, which the
    action's heightening.interval covers. The extra dice go onto the spell's own first damage effect
    rather than arriving as a second one, so a heightened persistent burn stays one condition and the
    log still reads as a single damage line.
*/

import { mapOutcomes } from "../../utility/mapOutcomes.ts";
import type { Dice, DicePool } from "../../utility/diceUtils.ts";
import type { ActionEffect, ActionModule, AmountEffect } from "../../types/action.ts";

type Ranked = Pick<ActionModule, "rank" | "heightening"> | null | undefined;

//Highest rank a spell can be cast at
export const MAX_RANK = 10;

//Rank a spell is written at. A cantrip is written at rank 1 and heightens from there, so 0 reads as 1.
export const baseRank = (module: Ranked): number => (module?.rank === 0 ? 1 : (module?.rank ?? 1));

export const isCantrip = (module: Ranked): boolean => module?.rank === 0;

//Cantrips are always cast at half the caster's level rounded up, never at a rank the player picks
export const cantripRank = (level = 1): number => Math.max(1, Math.min(MAX_RANK, Math.ceil(level / 2)));

//The rank this cast actually happens at: the caster's choice for a spell, level-derived for a cantrip
export function resolveCastRank(module: Ranked, requestedRank: number | null | undefined, casterLevel: number | undefined): number {
    const base = baseRank(module);
    if (isCantrip(module)) return cantripRank(casterLevel);
    if (requestedRank == null || !Number.isFinite(requestedRank)) return base;
    return Math.max(base, Math.min(MAX_RANK, Math.trunc(requestedRank)));
}

//How many heightening steps separate the cast rank from the rank the spell is written at
export function heighteningSteps(module: Ranked, castRank: number): number {
    const base = baseRank(module);
    const interval = module?.heightening?.interval ?? 1;
    if (interval < 1) return 0;
    return Math.max(0, Math.floor((castRank - base) / interval));
}

/*
    Folds the extra dice into a stored number. Same die size grows the count, a new size takes the
    bonusDice slot, and a third size has nowhere left to go, so it is handed back as overflow for the
    caller to add as its own effect.
*/
function boostNumber(
    number: Dice | undefined, extraDice: DicePool | null, extraFlat: number,
): { number: Dice; overflow: DicePool | null } {
    const base = number ?? { numRolled: 0, diceRolled: 1, modifier: 0 };
    const next: Dice = { ...base, modifier: (base.modifier ?? 0) + extraFlat };
    if (!extraDice) return { number: next, overflow: null };
    if ((base.numRolled ?? 0) > 0 && base.diceRolled === extraDice.diceRolled) {
        next.numRolled = base.numRolled + extraDice.numRolled;
        return { number: next, overflow: null };
    }
    if (!(base.numRolled > 0)) {
        return { number: { ...next, numRolled: extraDice.numRolled, diceRolled: extraDice.diceRolled }, overflow: null };
    }
    const bonus = base.bonusDice;
    if (!bonus?.numRolled) return { number: { ...next, bonusDice: { ...extraDice } }, overflow: null };
    if (bonus.diceRolled === extraDice.diceRolled) {
        return { number: { ...next, bonusDice: { ...bonus, numRolled: bonus.numRolled + extraDice.numRolled } }, overflow: null };
    }
    return { number: next, overflow: extraDice };
}

//The effect a heightened spell grows: its own first damage, or its first healing when it deals none.
//Crit spec and class riders are somebody else's dice and are skipped.
function indexToGrow(effects: ActionEffect[]): number {
    const own = (e: AmountEffect) => !e._critSpec && !e._classRider;
    const damage = effects.findIndex(e => e.type === "damage" && own(e));
    if (damage >= 0) return damage;
    return effects.findIndex(e => e.type === "healing" && own(e));
}

//Returns the module with every outcome heightened by `steps`, or the module untouched when it is not
//a spell, has no heightening entry, or is being cast at the rank it is written at.
export function withHeightening<Action extends ActionModule>(module: Action, steps: number): Action {
    const heightening = module?.heightening;
    if (module?.category !== "spell" || !heightening || steps <= 0) return module;

    const dice = heightening.dice;
    const extraDice = dice && dice.numRolled > 0 && dice.diceRolled > 0
        ? { numRolled: dice.numRolled * steps, diceRolled: dice.diceRolled }
        : null;
    const extraFlat = (heightening.flat ?? 0) * steps;
    if (!extraDice && !extraFlat) return module;

    const patchEffects = (effects: ActionEffect[]): ActionEffect[] => {
        const index = indexToGrow(effects);
        const target = effects[index];
        if (target?.type !== "damage" && target?.type !== "healing") return effects;
        const { number, overflow } = boostNumber(target.number, extraDice, extraFlat);
        const patched = effects.map((e, i) => i === index ? { ...target, number } : e);
        if (!overflow) return patched;
        //A third die size does not fit the stored shape, so it rides along as its own effect
        return [...patched, { ...target, _heightened: true, number: { numRolled: overflow.numRolled, diceRolled: overflow.diceRolled, modifier: 0 } }];
    };

    return {
        ...module,
        outcomes: mapOutcomes(module.outcomes, outcome => ({ ...outcome, effects: patchEffects(outcome?.effects ?? []) })),
    };
}
