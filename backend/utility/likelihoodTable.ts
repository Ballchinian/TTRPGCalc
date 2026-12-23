import { OUTCOME_KEYS, outcomeAt, type Outcome, type OutcomeTable } from "../data/outcomeDefs.ts";
import { faceWeights, type RollAdjust } from "../modules/actions/fortune.ts";

export interface Likelihood {
    totalAvgMultiplier: number;
    chanceOfOutcome: Record<Outcome, number>;
}

//PF2e: beating or missing the DC by this margin upgrades/downgrades outcome by one degree
const CRIT_MARGIN = 10;
const D20_FACES = 20;
//The one face that upgrades regardless of the total, unlike a lowered critThreshold
const NATURAL_TWENTY = 20;

//multiplierTable: an object keyed by outcome (e.g. MULTIPLIER_TABLE or BASIC_SAVE_MULTIPLIER_TABLE)
//outcomeShift moves every degree in the roller's favour when positive, mirroring successTable
//rollAdjust is "fortune" or "misfortune": the faces stop being equally likely, so each carries a weight
export default function likelihoodTable(
    targetDC: number, rollModifier: number, multiplierTable: OutcomeTable, critThreshold = 20, outcomeShift = 0,
    rollAdjust: RollAdjust | null = null,
): Likelihood {
    const chanceOfOutcome = { criticalSuccess: 0, success: 0, failure: 0, criticalFailure: 0 };
    let totalAvgMultiplier = 0;
    const { weights, total: weightTotal } = faceWeights(rollAdjust);

    //The number needed on the d20; negative means the modifier alone beats the DC
    const targetNumber = targetDC - rollModifier;
    for (let roll = 1; roll <= D20_FACES; roll++) {
        let degreeOfSuccess = 0;
        //Mirrors successTable: a lowered threshold only upgrades a roll that already met the DC
        if (roll >= critThreshold) {
            if (roll === NATURAL_TWENTY || roll >= targetNumber) degreeOfSuccess++;
        }
        else if (roll === 1) degreeOfSuccess--;
        let outcomeIndex = 0;
        if (targetNumber - roll >= CRIT_MARGIN) {
            //nat-20 still upgrades from crit failure to failure; nat-1 cannot go below crit failure
            if (degreeOfSuccess === -1) degreeOfSuccess = 0;
            outcomeIndex = 0;
        } else if (targetNumber - roll > 0) {
            outcomeIndex = 1;
        } else if (targetNumber - roll <= -CRIT_MARGIN) {
            //nat-1 still degrades from crit success to success; nat-20 cannot go above crit success
            if (degreeOfSuccess === 1) degreeOfSuccess = 0;
            outcomeIndex = 3;
        } else {
            outcomeIndex = 2;
        }
        //rollerKey is always in roller's POV; multiplierTable must also be in roller's POV
        //(attacks: actor's POV via MULTIPLIER_TABLE, saves: target's POV via BASIC_SAVE_MULTIPLIER_TABLE)
        const rollerKey = outcomeAt(outcomeIndex + degreeOfSuccess + outcomeShift);
        const weight = weights[roll] ?? 0;
        chanceOfOutcome[rollerKey] += weight;
        totalAvgMultiplier += (multiplierTable[rollerKey] ?? 0) * weight;
    }
    //One division at the end turns the counts into probabilities (0.0 to 1.0)
    totalAvgMultiplier /= weightTotal;
    for (const key of OUTCOME_KEYS) chanceOfOutcome[key] /= weightTotal;
    //chanceOfOutcome stays in roller's POV (actor's POV for attacks, target's POV for saves)
    return { totalAvgMultiplier, chanceOfOutcome };
}
