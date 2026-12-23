export type RollAdjust = "fortune" | "misfortune";

export const FORTUNE = "fortune";
export const MISFORTUNE = "misfortune";

const D20_FACES = 20;

//PF2e: fortune and misfortune on the same roll cancel out
export function rollAdjustment({ fortune, misfortune }: { fortune?: boolean; misfortune?: boolean }): RollAdjust | null {
    if (fortune && misfortune) return null;
    if (fortune) return FORTUNE;
    if (misfortune) return MISFORTUNE;
    return null;
}

export const keptRoll = (adjust: RollAdjust | null, rolls: number[]) =>
    adjust === MISFORTUNE ? Math.min(...rolls) : Math.max(...rolls);

export const rollCount = (adjust: RollAdjust | null) => (adjust ? 2 : 1);

//Whole counts, because summing twenty copies of 1/20 does not come back to exactly 1
export function faceWeights(adjust: RollAdjust | null) {
    const weights = new Array<number>(D20_FACES + 1).fill(0);
    for (let face = 1; face <= D20_FACES; face++) {
        if (adjust === FORTUNE) weights[face] = 2 * face - 1;
        else if (adjust === MISFORTUNE) weights[face] = 2 * (D20_FACES - face) + 1;
        else weights[face] = 1;
    }
    const total = adjust ? D20_FACES * D20_FACES : D20_FACES;
    return { weights, total };
}
