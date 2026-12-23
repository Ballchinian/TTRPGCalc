import { cantripRankFor, castableRanks, isCantrip } from "../../../../data/spellRanks";

export const rankOptions = (spell) => (isCantrip(spell.rank ?? null) ? [] : castableRanks(spell.rank ?? null));

export function castRankOf(spell, chosenRank, casterLevel) {
    if (!spell) return null;
    if (isCantrip(spell.rank ?? null)) return cantripRankFor(casterLevel);
    return chosenRank ?? Math.max(1, spell.rank ?? 1);
}
