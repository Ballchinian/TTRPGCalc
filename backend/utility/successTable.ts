import { OUTCOME_KEYS_INDEXED, outcomeAt, type Outcome } from "../data/outcomeDefs.ts";

export interface FaceBand {
    min: number;
    max: number;
}

const CRIT_MARGIN = 10;
const NATURAL_TWENTY = 20;
const BEST_DEGREE = OUTCOME_KEYS_INDEXED.length - 1;

function degreeFromTotal(total: number, targetDC: number): number {
    if (total >= targetDC + CRIT_MARGIN) return 3;
    if (total >= targetDC) return 2;
    return total > targetDC - CRIT_MARGIN ? 1 : 0;
}

//PF2e: a lowered threshold only upgrades a roll that met the DC, while a natural 20 always upgrades
function stepsFromFace(face: number, metDC: boolean, critThreshold: number): number {
    if (face >= critThreshold) return face === NATURAL_TWENTY || metDC ? 1 : 0;
    return face === 1 ? -1 : 0;
}

export default function successTable(
    targetDC: number, rollModifier: number, diceResult: number, critThreshold = 20, outcomeShift = 0,
): Outcome {
    if (!Number.isFinite(targetDC) || !Number.isFinite(rollModifier) || !Number.isFinite(diceResult)) {
        throw new RangeError(`successTable received non-finite inputs: DC=${targetDC} mod=${rollModifier} roll=${diceResult}`);
    }
    const total = diceResult + rollModifier;
    const degree = degreeFromTotal(total, targetDC) + stepsFromFace(diceResult, total >= targetDC, critThreshold);

    //PF2e: incapacitation shifts the finished degree, after the natural 1 and natural 20 adjustments
    return outcomeAt(Math.max(0, Math.min(BEST_DEGREE, degree)) + outcomeShift);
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
