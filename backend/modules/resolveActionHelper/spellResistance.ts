import { effectModules } from "../effects/effectModules/effectModules.ts";
import type { PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { ActionEntry } from "../../types/resolution.ts";

//Focus spells granted by a class have no category, and PF2e gives the focus trait to nothing but spells
export const isSpell = ({ category, traits }: PreparedAction) =>
    category === "spell" || (traits ?? []).some(t => t.name === "focus");

export function spellResistanceOf(char: Combatant | undefined, { fromSpell }: ActionEntry): number {
    if (!fromSpell) return 0;
    const values = (char?.effects ?? []).filter(e => effectModules[e.slug]?.resistsSpells).map(e => e.value);
    return Math.max(0, ...values);
}
