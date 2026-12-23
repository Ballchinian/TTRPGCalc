export interface DicePool {
    numRolled: number;
    diceRolled: number;
}

export interface Dice extends DicePool {
    modifier: number;
    bonusDice?: DicePool | null;
}

//Dice off a character sheet, whose config is free-form
export const isRollable = (value: unknown): value is DicePool => {
    const pool = value as Partial<DicePool> | null | undefined;
    return typeof pool === "object" && Number(pool?.numRolled) > 0 && Number(pool?.diceRolled) > 0;
};

//Parses "NdM" or "NdM+C" into the { numRolled, diceRolled, modifier } shape the helpers below expect.
//Returns null for anything else, so a caller can fall back rather than resolve a broken number.
export const parseDiceString = (str: unknown): Dice | null => {
    const m = String(str ?? "").match(/^(\d+)d(\d+)([+-]\d+)?$/i);
    if (!m) return null;
    return { numRolled: Number(m[1]), diceRolled: Number(m[2]), modifier: m[3] ? Number(m[3]) : 0 };
};

/*
    `rng` is the seeded stream a repeatable resolve draws from; live play passes nothing and gets Math.random, which
    is why every signature here takes it last and defaults it.
*/
export const sumOfDice = ({ numRolled, diceRolled, modifier, bonusDice }: Dice, multiplier = 1, rng = Math.random): number => {
    if (!Number.isFinite(numRolled) || !Number.isFinite(diceRolled) || !Number.isFinite(modifier)) {
        throw new RangeError(`sumOfDice received non-finite inputs: ${numRolled}d${diceRolled}+${modifier}`);
    }
    if (numRolled < 0) throw new RangeError(`sumOfDice: numRolled must be >= 0, got ${numRolled}`);
    if (diceRolled < 1) throw new RangeError(`sumOfDice: diceRolled must be >= 1, got ${diceRolled}`);
    let total = 0;
    for (let i = 0; i < numRolled; i++) {
        total += Math.floor(rng() * diceRolled) + 1; //+1 shifts 0-based floor to 1-based die face
    }
    if (bonusDice) {
        if (!Number.isFinite(bonusDice.numRolled) || !Number.isFinite(bonusDice.diceRolled)) {
            throw new RangeError(`sumOfDice received non-finite bonusDice: ${bonusDice.numRolled}d${bonusDice.diceRolled}`);
        }
        if (bonusDice.numRolled < 0) throw new RangeError(`sumOfDice: bonusDice.numRolled must be >= 0, got ${bonusDice.numRolled}`);
        if (bonusDice.diceRolled < 1) throw new RangeError(`sumOfDice: bonusDice.diceRolled must be >= 1, got ${bonusDice.diceRolled}`);
        for (let i = 0; i < bonusDice.numRolled; i++) {
            total += Math.floor(rng() * bonusDice.diceRolled) + 1;
        }
    }
    //PF2e rule: roll normally (dice + modifier), then double/halve the total; floor and clamp to 0
    return Math.max(0, Math.floor((total + modifier) * multiplier));
};

//Same as sumOfDice but also returns individual die results for display
export const sumOfDiceDetailed = ({ numRolled, diceRolled, modifier, bonusDice }: Dice, multiplier = 1, rng = Math.random) => {
    if (!Number.isFinite(numRolled) || !Number.isFinite(diceRolled) || !Number.isFinite(modifier)) {
        throw new RangeError(`sumOfDiceDetailed received non-finite inputs: ${numRolled}d${diceRolled}+${modifier}`);
    }
    if (numRolled < 0) throw new RangeError(`sumOfDiceDetailed: numRolled must be >= 0, got ${numRolled}`);
    if (diceRolled < 1) throw new RangeError(`sumOfDiceDetailed: diceRolled must be >= 1, got ${diceRolled}`);
    const rolls: number[] = [];
    for (let i = 0; i < numRolled; i++) {
        rolls.push(Math.floor(rng() * diceRolled) + 1); //+1 shifts 0-based floor to 1-based die face
    }
    const bonusRolls: number[] = [];
    if (bonusDice) {
        if (!Number.isFinite(bonusDice.numRolled) || !Number.isFinite(bonusDice.diceRolled)) {
            throw new RangeError(`sumOfDiceDetailed received non-finite bonusDice: ${bonusDice.numRolled}d${bonusDice.diceRolled}`);
        }
        if (bonusDice.numRolled < 0) throw new RangeError(`sumOfDiceDetailed: bonusDice.numRolled must be >= 0, got ${bonusDice.numRolled}`);
        if (bonusDice.diceRolled < 1) throw new RangeError(`sumOfDiceDetailed: bonusDice.diceRolled must be >= 1, got ${bonusDice.diceRolled}`);
        for (let i = 0; i < bonusDice.numRolled; i++) {
            bonusRolls.push(Math.floor(rng() * bonusDice.diceRolled) + 1);
        }
    }
    const allSum = rolls.reduce((s, r) => s + r, 0) + bonusRolls.reduce((s, r) => s + r, 0);
    const total = Math.max(0, Math.floor((allSum + modifier) * multiplier));
    return { total, rolls, bonusRolls, modifier, multiplier };
};

/*
    The expectation with no rounding of any kind, for anything that reports an estimate rather than
    moving HP with it: floored, a 6.9 and a 6.0 both print as 6, which is the difference an averaged
    mode exists to show. avgOfDice below is this floored, which is what actually reaches a hit point.
*/
export const exactAvgOfDice = ({ numRolled, diceRolled, modifier, bonusDice }: Dice, multiplier = 1): number => {
    if (!Number.isFinite(numRolled) || !Number.isFinite(diceRolled) || !Number.isFinite(modifier) || !Number.isFinite(multiplier)) {
        throw new RangeError(`exactAvgOfDice received non-finite inputs: ${numRolled}d${diceRolled}+${modifier} x${multiplier}`);
    }
    if (numRolled < 0) throw new RangeError(`exactAvgOfDice: numRolled must be >= 0, got ${numRolled}`);
    if (diceRolled < 1) throw new RangeError(`exactAvgOfDice: diceRolled must be >= 1, got ${diceRolled}`);
    //(faces + 1) / 2 = mean of uniform distribution over 1..faces (e.g. d6 avg = 3.5)
    const bonusAvg = bonusDice && Number.isFinite(bonusDice.numRolled) && Number.isFinite(bonusDice.diceRolled)
        ? bonusDice.numRolled * (bonusDice.diceRolled + 1) / 2
        : 0;
    return Math.max(0, (numRolled * (diceRolled + 1) / 2 + bonusAvg + modifier) * multiplier);
};

export const avgOfDice = (number: Dice, multiplier = 1) => Math.floor(exactAvgOfDice(number, multiplier));

export const diceFormat = ({ numRolled, diceRolled, modifier, bonusDice }: Dice): string => {
    const bonusStr = bonusDice ? `+${bonusDice.numRolled}d${bonusDice.diceRolled}` : "";
    const safeMod = Number.isFinite(modifier) ? modifier : 0;
    const mod = safeMod > 0 ? `+${safeMod}` : safeMod < 0 ? `${safeMod}` : "";
    //numRolled=0 means flat modifier only (no dice component)
    if (numRolled === 0) return `${safeMod}${bonusStr}`;
    return `${numRolled}d${diceRolled}${bonusStr}${mod}`;
};
