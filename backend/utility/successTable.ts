import { OUTCOME_KEYS_INDEXED, outcomeAt, type Outcome } from "../data/outcomeDefs.ts";

export interface FaceBand {
    min: number;
    max: number;
}

export interface D20Rules {
    beatByTen: boolean;
    naturalTwenty: "step" | "critical" | "ignore";
    naturalOne: "step" | "miss" | "ignore";
}

export const PATHFINDER_ROLL: D20Rules = { beatByTen: true, naturalTwenty: "step", naturalOne: "step" };

const CRIT_MARGIN = 10;
const NATURAL_TWENTY = 20;
const BEST_DEGREE = OUTCOME_KEYS_INDEXED.length - 1;
const FAILURE = OUTCOME_KEYS_INDEXED.indexOf("failure");

function degreeFromTotal(total: number, targetDC: number, beatByTen: boolean): number {
    if (total >= targetDC) return beatByTen && total >= targetDC + CRIT_MARGIN ? 3 : 2;
    return beatByTen && total <= targetDC - CRIT_MARGIN ? 0 : 1;
}

//PF2e: a lowered threshold only counts for a roll that met the DC, while a natural 20 always counts
const isCritFace = (face: number, metDC: boolean, critThreshold: number) =>
    face >= critThreshold && (face === NATURAL_TWENTY || metDC);

function degreeOf(face: number, total: number, targetDC: number, critThreshold: number, rules: D20Rules): number {
    const { beatByTen, naturalTwenty, naturalOne } = rules;
    const degree = degreeFromTotal(total, targetDC, beatByTen);
    if (face >= critThreshold) {
        if (naturalTwenty === "ignore" || !isCritFace(face, total >= targetDC, critThreshold)) return degree;
        return naturalTwenty === "critical" ? BEST_DEGREE : degree + 1;
    }
    if (face !== 1 || naturalOne === "ignore") return degree;
    return naturalOne === "miss" ? FAILURE : degree - 1;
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

export function outcomeFaces(targetDC: number, rollModifier: number, critThreshold = 20, outcomeShift = 0, rules = PATHFINDER_ROLL) {
    const faces: Record<Outcome, FaceBand | null> = { criticalSuccess: null, success: null, failure: null, criticalFailure: null };
    for (let face = 1; face <= D20_FACES; face++) {
        const key = successTable(targetDC, rollModifier, face, critThreshold, outcomeShift, rules);
        const band = faces[key];
        if (!band) faces[key] = { min: face, max: face };
        else band.max = face;
    }
    return faces;
}
