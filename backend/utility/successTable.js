import { OUTCOME_KEYS_INDEXED } from "../data/outcomeDefs.js";

//PF2e: beating or missing the DC by this margin upgrades/downgrades outcome by one degree
const CRIT_MARGIN = 10;
//The one face that upgrades regardless of the total, unlike a lowered critThreshold
const NATURAL_TWENTY = 20;

/*
    outcomeShift moves the finished degree of success, in the roller's favour when positive. It is
    how the incapacitation trait is applied: the shift lands after the nat-1 and nat-20 adjustments,
    because "improves its degree of success by one step" reads the result, not the die.
*/
export default function successTable(targetDC, rollModifier, diceResult, critThreshold = 20, outcomeShift = 0) {
    //critThreshold = 20: the die-face value (nat-20 by default) that upgrades the degree of success
    if (!Number.isFinite(targetDC) || !Number.isFinite(rollModifier) || !Number.isFinite(diceResult)) {
        throw new RangeError(`successTable received non-finite inputs: DC=${targetDC} mod=${rollModifier} roll=${diceResult}`);
    }
    const total = diceResult + rollModifier;
    //PF2e: nat-20 is not always a crit; critThreshold roll upgrades degree, nat-1 downgrades it
    let outcomeIndex;
    let degreeOfSuccess = 0;
    /*
        Keen and its kin lower the threshold but only upgrade a result that already met the DC:
        a 19 on a keen weapon that missed stays a miss. A nat 20 upgrades whatever the total was.
        The outer if/else prevents a double-apply at threshold 1.
    */
    if (diceResult >= critThreshold) {
        if (diceResult === NATURAL_TWENTY || total >= targetDC) degreeOfSuccess++;
    }
    else if (diceResult === 1) degreeOfSuccess--;

    //Crit Failure
    if (total <= targetDC - CRIT_MARGIN) {
        if (degreeOfSuccess === -1) degreeOfSuccess = 0; //Cant have a value worse than crit failure
        outcomeIndex = 0;
    }
    //Failure: strictly below DC, meeting the DC exactly is a success
    else if (total < targetDC) {
        outcomeIndex = 1;
    }
    //Crit Success
    else if (total >= targetDC + CRIT_MARGIN) {
        if (degreeOfSuccess === 1) degreeOfSuccess = 0; //Cant have a value better than crit success
        outcomeIndex = 3;
    }
    //Success
    else {
        outcomeIndex = 2;
    }

    //Clamp to valid index range to prevent undefined on edge cases
    const clampedIndex = Math.max(0, Math.min(3, outcomeIndex + degreeOfSuccess + outcomeShift));
    //Always return the roller's POV: for saves the roller is the target, key = target's outcome
    return OUTCOME_KEYS_INDEXED[clampedIndex];
}

//Faces on a d20, the only die a check is ever rolled on
const D20_FACES = 20;

/*
    Which d20 faces produce each degree of success, as the band {min, max} of the faces that reach it,
    or null for a degree no face can. Read straight off successTable rather than re-deriving its
    margins, so a lowered crit threshold, the incapacitation shift and the nat-1 and nat-20 rules all
    carry over for free.

    This is the shape of every "you know the roll before you commit to it" mechanic - Devise a
    Stratagem's stored d20, a Hero Point reroll, a wizard's Diviner's Sight - none of which can be
    simulated in a mode with no die to hold. What the player actually wants from them is not a
    simulated die, it is the face that changes the answer, and that is the same question on any roll.
*/
export function outcomeFaces(targetDC, rollModifier, critThreshold = 20, outcomeShift = 0) {
    const faces = { criticalSuccess: null, success: null, failure: null, criticalFailure: null };
    for (let face = 1; face <= D20_FACES; face++) {
        const key = successTable(targetDC, rollModifier, face, critThreshold, outcomeShift);
        //Bands are contiguous: only face 1 steps down and only the threshold faces step up, and both
        //sit at an end. min/max stays honest even if a future rule breaks that.
        if (!faces[key]) faces[key] = { min: face, max: face };
        else faces[key].max = face;
    }
    return faces;
}
