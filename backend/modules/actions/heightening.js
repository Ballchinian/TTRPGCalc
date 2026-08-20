/*
    Casting a spell above the rank it is written at. PF2e writes this two ways, "Heightened (+1)" for
    a step every rank and "Heightened (2nd)" style entries for a step every other rank, which the
    action's heightening.interval covers. The extra dice go onto the spell's own first damage effect
    rather than arriving as a second one, so a heightened persistent burn stays one condition and the
    log still reads as a single damage line.
*/

//Highest rank a spell can be cast at
export const MAX_RANK = 10;

//Rank a spell is written at. A cantrip is written at rank 1 and heightens from there, so 0 reads as 1.
export const baseRank = (module) => (module?.rank === 0 ? 1 : (module?.rank ?? 1));

export const isCantrip = (module) => module?.rank === 0;

//Cantrips are always cast at half the caster's level rounded up, never at a rank the player picks
export const cantripRank = (level) => {
    const lvl = Number.isFinite(level) ? level : 1;
    return Math.max(1, Math.min(MAX_RANK, Math.ceil(lvl / 2)));
};

//The rank this cast actually happens at: the caster's choice for a spell, level-derived for a cantrip
export function resolveCastRank(module, requestedRank, casterLevel) {
    const base = baseRank(module);
    if (isCantrip(module)) return cantripRank(casterLevel);
    if (!Number.isFinite(requestedRank)) return base;
    return Math.max(base, Math.min(MAX_RANK, Math.trunc(requestedRank)));
}

//How many heightening steps separate the cast rank from the rank the spell is written at
export function heighteningSteps(module, castRank) {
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
function boostNumber(number, extraDice, extraFlat) {
    const base = number ?? { numRolled: 0, diceRolled: 1, modifier: 0 };
    const next = { ...base, modifier: (base.modifier ?? 0) + extraFlat };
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
function indexToGrow(effects) {
    const own = e => !e._critSpec && !e._classRider;
    const damage = effects.findIndex(e => e.type === "damage" && own(e));
    if (damage >= 0) return damage;
    return effects.findIndex(e => e.type === "healing" && own(e));
}

//Returns the module with every outcome heightened by `steps`, or the module untouched when it is not
//a spell, has no heightening entry, or is being cast at the rank it is written at.
export function withHeightening(module, steps) {
    const heightening = module?.heightening;
    if (module?.category !== "spell" || !heightening || steps <= 0) return module;

    const dice = heightening.dice;
    const extraDice = dice?.numRolled > 0 && dice?.diceRolled > 0
        ? { numRolled: dice.numRolled * steps, diceRolled: dice.diceRolled }
        : null;
    const extraFlat = (heightening.flat ?? 0) * steps;
    if (!extraDice && !extraFlat) return module;

    const patchEffects = (effects) => {
        const index = indexToGrow(effects);
        if (index < 0) return effects;
        const target = effects[index];
        const { number, overflow } = boostNumber(target.number, extraDice, extraFlat);
        const patched = effects.map((e, i) => i === index ? { ...e, number } : e);
        if (!overflow) return patched;
        //A third die size does not fit the stored shape, so it rides along as its own effect
        return [...patched, { ...target, _heightened: true, number: { numRolled: overflow.numRolled, diceRolled: overflow.diceRolled, modifier: 0 } }];
    };

    return {
        ...module,
        outcomes: Object.fromEntries(
            Object.entries(module.outcomes ?? {}).map(([key, outcome]) => [
                key, { ...outcome, effects: patchEffects(outcome?.effects ?? []) },
            ])
        ),
    };
}
