import { cantripRankFor, castableRanks, isCantrip } from "../../../../data/spellRanks";
import type { SavedAction } from "../../../../store/gameDataStore";

export const rankOptions = (spell: SavedAction) => (isCantrip(spell.rank ?? null) ? [] : castableRanks(spell.rank ?? null));

export function castRankOf(spell: SavedAction | null, chosenRank: number | null, casterLevel: number | undefined) {
    if (!spell) return null;
    if (isCantrip(spell.rank ?? null)) return cantripRankFor(casterLevel);
    return chosenRank ?? Math.max(1, spell.rank ?? 1);
}
