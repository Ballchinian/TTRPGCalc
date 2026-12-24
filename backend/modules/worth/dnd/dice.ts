export interface Dice {
    count: number;
    sides: number;
}

export const averageOf = (dice: Dice[]) => dice.reduce((total, { count, sides }) => total + count * (sides + 1) / 2, 0);

//Dice with an even number of sides total an odd number half the time, and halving rounds down
export const averageHalf = (dice: Dice[]) => averageOf(dice) / 2 - 1 / 4;
