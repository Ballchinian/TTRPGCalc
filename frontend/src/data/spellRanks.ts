export const CANTRIP_RANK = 0;
export const MAX_SPELL_RANK = 10;

export const RANK_ORDINALS = ["Cantrip", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];

export const rankLabel = (rank: number) => RANK_ORDINALS[rank] ?? `${rank}`;

export const SPELL_RANKS = Array.from({ length: MAX_SPELL_RANK + 1 }, (_, i) => i);

export const isCantrip = (rank: number | null | undefined) => rank === CANTRIP_RANK;

//PF2e: a cantrip is always cast at half the caster's level, rounded up
export const cantripRankFor = (level: number | null | undefined) => {
    const lvl = typeof level === "number" && Number.isFinite(level) ? level : 1;
    return Math.max(1, Math.min(MAX_SPELL_RANK, Math.ceil(lvl / 2)));
};

export const castableRanks = (rank: number | null | undefined) => {
    const base = isCantrip(rank) ? 1 : (rank ?? 1);
    return Array.from({ length: MAX_SPELL_RANK - base + 1 }, (_, i) => base + i);
};
