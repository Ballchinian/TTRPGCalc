/*
    Fortune and misfortune: roll twice and keep the better or the worse d20. Several caster effects are
    built on it, and it moves a result without moving any modifier, so a fight resolved without it
    reports hit rates that never happened.
*/

export type RollAdjust = "fortune" | "misfortune";

export const FORTUNE = "fortune";
export const MISFORTUNE = "misfortune";

//Faces on a d20, the only die a check is ever rolled on
const D20_FACES = 20;

//PF2e: the two cancel rather than stacking, so a roll under both is a single ordinary roll
export function rollAdjustment({ fortune, misfortune }: { fortune?: boolean; misfortune?: boolean }): RollAdjust | null {
    if (fortune && misfortune) return null;
    if (fortune) return FORTUNE;
    if (misfortune) return MISFORTUNE;
    return null;
}

//The face kept out of the rolls made. The modifier is the same on both, so the higher face is the better roll.
export const keptRoll = (adjust: RollAdjust | null, rolls: number[]) =>
    adjust === MISFORTUNE ? Math.min(...rolls) : Math.max(...rolls);

//How many d20s an adjustment asks for
export const rollCount = (adjust: RollAdjust | null) => (adjust ? 2 : 1);

/*
    How often each face ends up being the one kept, indexed 1 to 20. Keeping the higher of two rolls
    lands on face r in (2r-1) of the 400 pairs, and keeping the lower is that distribution read
    backwards. The averaged modes need this because they weigh every face rather than rolling one.

    Returned as whole counts over a total rather than as fractions: summing twenty copies of 1/20
    does not come back to exactly 1, and the odds shown in the log are compared for equality.
*/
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
