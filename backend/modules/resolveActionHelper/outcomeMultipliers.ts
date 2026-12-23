import { BASIC_SAVE_MULTIPLIER_TABLE, MULTIPLIER_TABLE, type Outcome } from "../../data/outcomeDefs.ts";
import type { AmountEffect } from "../../types/action.ts";

export const multiplierTableFor = (isSave: boolean) => (isSave ? BASIC_SAVE_MULTIPLIER_TABLE : MULTIPLIER_TABLE);

//A save always scales by its degree, while an attack's effect may set its own multiplier
export const outcomeMultiplier = (effect: AmountEffect, key: Outcome, isSave: boolean): number =>
    (isSave ? multiplierTableFor(isSave)[key] : effect.multiplier ?? multiplierTableFor(isSave)[key]);
