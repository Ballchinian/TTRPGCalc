import { OUTCOME_KEYS, type Outcome, type OutcomeTable } from "../data/outcomeDefs.ts";
import { faceWeights, type RollAdjust } from "../modules/actions/fortune.ts";
import successTable, { PATHFINDER_ROLL } from "./successTable.ts";

export interface Likelihood {
    totalAvgMultiplier: number;
    chanceOfOutcome: Record<Outcome, number>;
}

const D20_FACES = 20;

export function chancesOf(resultFor: (face: number) => Outcome, rollAdjust: RollAdjust | null): Record<Outcome, number> {
    const chances = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    const { weights, total } = faceWeights(rollAdjust);
    for (let face = 1; face <= D20_FACES; face++) chances[resultFor(face)] += weights[face] ?? 0;
    for (const key of OUTCOME_KEYS) chances[key] /= total;
    return chances;
}

export default function likelihoodTable(
    targetDC: number, rollModifier: number, multiplierTable: OutcomeTable, critThreshold = 20, outcomeShift = 0,
    rollAdjust: RollAdjust | null = null, rules = PATHFINDER_ROLL,
): Likelihood {
    const chanceOfOutcome = chancesOf(face => successTable(targetDC, rollModifier, face, critThreshold, outcomeShift, rules), rollAdjust);
    const totalAvgMultiplier = OUTCOME_KEYS.reduce((sum, key) => sum + (multiplierTable[key] ?? 0) * chanceOfOutcome[key], 0);
    return { totalAvgMultiplier, chanceOfOutcome };
}
