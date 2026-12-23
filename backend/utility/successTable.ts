import { outcomeAt, type Outcome } from "../data/outcomeDefs.ts";

export interface FaceBand {
    min: number;
    max: number;
}

const CRIT_MARGIN = 10;
const NATURAL_TWENTY = 20;

export default function successTable(
    targetDC: number, rollModifier: number, diceResult: number, critThreshold = 20, outcomeShift = 0,
): Outcome {
    if (!Number.isFinite(targetDC) || !Number.isFinite(rollModifier) || !Number.isFinite(diceResult)) {
        throw new RangeError(`successTable received non-finite inputs: DC=${targetDC} mod=${rollModifier} roll=${diceResult}`);
    }
    const total = diceResult + rollModifier;
    let outcomeIndex: number;
    let degreeOfSuccess = 0;
    //PF2e: a lowered threshold only upgrades a roll that met the DC, while a natural 20 always upgrades
    if (diceResult >= critThreshold) {
        if (diceResult === NATURAL_TWENTY || total >= targetDC) degreeOfSuccess++;
    }
    else if (diceResult === 1) degreeOfSuccess--;

    if (total <= targetDC - CRIT_MARGIN) {
        if (degreeOfSuccess === -1) degreeOfSuccess = 0;
        outcomeIndex = 0;
    }
    else if (total < targetDC) {
        outcomeIndex = 1;
    }
    else if (total >= targetDC + CRIT_MARGIN) {
        if (degreeOfSuccess === 1) degreeOfSuccess = 0;
        outcomeIndex = 3;
    }
    else {
        outcomeIndex = 2;
    }

    //PF2e: incapacitation shifts the finished degree, after the natural 1 and natural 20 adjustments
    return outcomeAt(outcomeIndex + degreeOfSuccess + outcomeShift);
}

const D20_FACES = 20;

export function outcomeFaces(targetDC: number, rollModifier: number, critThreshold = 20, outcomeShift = 0) {
    const faces: Record<Outcome, FaceBand | null> = { criticalSuccess: null, success: null, failure: null, criticalFailure: null };
    for (let face = 1; face <= D20_FACES; face++) {
        const key = successTable(targetDC, rollModifier, face, critThreshold, outcomeShift);
        const band = faces[key];
        if (!band) faces[key] = { min: face, max: face };
        else band.max = face;
    }
    return faces;
}
