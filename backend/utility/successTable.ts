import { OUTCOME_KEYS_INDEXED, outcomeAt, type Outcome } from "../data/outcomeDefs.ts";

export interface FaceBand {
    min: number;
    max: number;
}

export interface D20Rules {
    beatByTen: boolean;
    naturals: "step" | "decide" | "ignore";
}

const PATHFINDER_ROLL: D20Rules = { beatByTen: true, naturals: "step" };

const CRIT_MARGIN = 10;
const NATURAL_TWENTY = 20;
const BEST_DEGREE = OUTCOME_KEYS_INDEXED.length - 1;
const FAILURE = OUTCOME_KEYS_INDEXED.indexOf("failure");

function degreeFromTotal(total: number, targetDC: number, beatByTen: boolean): number {
    if (total >= targetDC) return beatByTen && total >= targetDC + CRIT_MARGIN ? 3 : 2;
    return beatByTen && total <= targetDC - CRIT_MARGIN ? 0 : 1;
}

const isCritFace = (face: number, metDC: boolean, critThreshold: number) =>
    face >= critThreshold && (face === NATURAL_TWENTY || metDC);

//PF2e: a lowered threshold only upgrades a roll that met the DC, while a natural 20 always upgrades
function stepsFromFace(face: number, metDC: boolean, critThreshold: number): number {
    if (face >= critThreshold) return isCritFace(face, metDC, critThreshold) ? 1 : 0;
    return face === 1 ? -1 : 0;
}

function degreeOf(face: number, total: number, targetDC: number, critThreshold: number, { beatByTen, naturals }: D20Rules): number {
    const metDC = total >= targetDC;
    if (naturals === "decide" && face === 1) return FAILURE;
    if (naturals === "decide" && isCritFace(face, metDC, critThreshold)) return BEST_DEGREE;
    return degreeFromTotal(total, targetDC, beatByTen) + (naturals === "step" ? stepsFromFace(face, metDC, critThreshold) : 0);
}

export default function successTable(
    targetDC: number, rollModifier: number, diceResult: number, critThreshold = 20, outcomeShift = 0,
    rules = PATHFINDER_ROLL,
): Outcome {
    if (!Number.isFinite(targetDC) || !Number.isFinite(rollModifier) || !Number.isFinite(diceResult)) {
        throw new RangeError(`successTable received non-finite inputs: DC=${targetDC} mod=${rollModifier} roll=${diceResult}`);
    }
    const degree = degreeOf(diceResult, diceResult + rollModifier, targetDC, critThreshold, rules);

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
