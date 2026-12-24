import { OUTCOME_KEYS, type Outcome, type OutcomeTable } from "../data/outcomeDefs.ts";
import { faceWeights, type RollAdjust } from "../modules/actions/fortune.ts";
import successTable from "./successTable.ts";

export interface Likelihood {
    totalAvgMultiplier: number;
    chanceOfOutcome: Record<Outcome, number>;
}

const D20_FACES = 20;

export default function likelihoodTable(
    targetDC: number, rollModifier: number, multiplierTable: OutcomeTable, critThreshold = 20, outcomeShift = 0,
    rollAdjust: RollAdjust | null = null,
): Likelihood {
    const chanceOfOutcome = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    let totalAvgMultiplier = 0;
    const { weights, total: weightTotal } = faceWeights(rollAdjust);

    for (let roll = 1; roll <= D20_FACES; roll++) {
        const outcome = successTable(targetDC, rollModifier, roll, critThreshold, outcomeShift);
        const weight = weights[roll] ?? 0;
        chanceOfOutcome[outcome] += weight;
        totalAvgMultiplier += (multiplierTable[outcome] ?? 0) * weight;
    }
    totalAvgMultiplier /= weightTotal;
    for (const key of OUTCOME_KEYS) chanceOfOutcome[key] /= weightTotal;
    return { totalAvgMultiplier, chanceOfOutcome };
}
