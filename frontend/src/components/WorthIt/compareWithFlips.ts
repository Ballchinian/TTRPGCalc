import { whatFlips } from "../../../../backend/modules/worth/flips.ts";
import { compareWorth, type Comparison as Fight } from "../../../../backend/modules/worth/worth.ts";
import type { PickedOption } from "../../store/worthStore";
import type { Comparison } from "./worthWords";

export function compareWithFlips(setting: Omit<Fight, "options">, [a, b]: (PickedOption | null)[]): Comparison | null {
    if (!a || !b) return null;
    const fight = { ...setting, options: [a, b] };
    const { options: [first, second], ...verdict } = compareWorth(fight);
    return first && second ? { ...verdict, options: [first, second], choices: [a, b], flips: whatFlips(fight) } : null;
}
