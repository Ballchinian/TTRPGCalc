import { OUTCOME_KEYS, outcomeAt, type Outcome, type OutcomeTable } from "../data/outcomeDefs.ts";
import { faceWeights, type RollAdjust } from "../modules/actions/fortune.ts";

export interface Likelihood {
    totalAvgMultiplier: number;
    chanceOfOutcome: Record<Outcome, number>;
}

const CRIT_MARGIN = 10;
const D20_FACES = 20;
const NATURAL_TWENTY = 20;

export default function likelihoodTable(
    targetDC: number, rollModifier: number, multiplierTable: OutcomeTable, critThreshold = 20, outcomeShift = 0,
    rollAdjust: RollAdjust | null = null,
): Likelihood {
    const chanceOfOutcome = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    let totalAvgMultiplier = 0;
    const { weights, total: weightTotal } = faceWeights(rollAdjust);

    const targetNumber = targetDC - rollModifier;
    for (let roll = 1; roll <= D20_FACES; roll++) {
        let degreeOfSuccess = 0;
        //PF2e: a lowered threshold only upgrades a roll that met the DC, while a natural 20 always upgrades
        if (roll >= critThreshold) {
            if (roll === NATURAL_TWENTY || roll >= targetNumber) degreeOfSuccess++;
        }
        else if (roll === 1) degreeOfSuccess--;
        let outcomeIndex = 0;
        if (targetNumber - roll >= CRIT_MARGIN) {
            if (degreeOfSuccess === -1) degreeOfSuccess = 0;
            outcomeIndex = 0;
        } else if (targetNumber - roll > 0) {
            outcomeIndex = 1;
        } else if (targetNumber - roll <= -CRIT_MARGIN) {
            if (degreeOfSuccess === 1) degreeOfSuccess = 0;
            outcomeIndex = 3;
        } else {
            outcomeIndex = 2;
        }
        const rollerKey = outcomeAt(outcomeIndex + degreeOfSuccess + outcomeShift);
        const weight = weights[roll] ?? 0;
        chanceOfOutcome[rollerKey] += weight;
        totalAvgMultiplier += (multiplierTable[rollerKey] ?? 0) * weight;
    }
    totalAvgMultiplier /= weightTotal;
    for (const key of OUTCOME_KEYS) chanceOfOutcome[key] /= weightTotal;
    return { totalAvgMultiplier, chanceOfOutcome };
}
