/*
    Spell rank, shared by the spell editor and the cast-rank picker. Rank 0 is a cantrip, which is
    never chosen: it is always cast at half the caster's level rounded up, which is why it is listed
    separately from the ranks a caster spends a slot on.
*/
export const CANTRIP_RANK = 0;
export const MAX_SPELL_RANK = 10;

export const RANK_ORDINALS = ["Cantrip", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];

export const rankLabel = (rank: number) => RANK_ORDINALS[rank] ?? `${rank}`;

//Every rank a spell can be written at, cantrip first
export const SPELL_RANKS = Array.from({ length: MAX_SPELL_RANK + 1 }, (_, i) => i);

export const isCantrip = (rank: number | null | undefined) => rank === CANTRIP_RANK;

//A cantrip's rank is the caster's level halved and rounded up, which is what heightens it
export const cantripRankFor = (level: number | null | undefined) => {
    const lvl = typeof level === "number" && Number.isFinite(level) ? level : 1;
    return Math.max(1, Math.min(MAX_SPELL_RANK, Math.ceil(lvl / 2)));
};

//Ranks this spell can be cast at: its own rank and everything above it
export const castableRanks = (rank: number | null | undefined) => {
    const base = isCantrip(rank) ? 1 : (rank ?? 1);
    return Array.from({ length: MAX_SPELL_RANK - base + 1 }, (_, i) => base + i);
};
