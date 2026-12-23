interface Incapacitation {
    incapacitation?: boolean;
    castRank?: number | null;
    actorLevel?: number;
    targetLevel?: number;
}

//PF2e: a spell is weighed against twice its rank, and any other ability against its own level
export const incapacitationCeiling = (castRank: number | null | undefined, actorLevel: number | undefined): number => {
    if (castRank && castRank > 0) return 2 * castRank;
    return actorLevel ?? 1;
};

export function incapacitationShift({ incapacitation, castRank, actorLevel, targetLevel }: Incapacitation): 0 | 1 {
    if (!incapacitation || targetLevel === undefined) return 0;
    return targetLevel > incapacitationCeiling(castRank, actorLevel) ? 1 : 0;
}
