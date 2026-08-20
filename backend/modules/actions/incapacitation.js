/*
    The incapacitation trait, which is what stops a 1st-rank sleep from dropping a boss. A spell is
    weighed against twice its rank: a creature above that improves whatever it rolled by one degree.
    An ability that is not a spell has no rank to double, and PF2e simply reads the level of the
    effect, which for a creature's own ability is the creature's level.
*/

//The highest target level the effect still bites at without being shrugged off
export const incapacitationCeiling = (castRank, actorLevel) => {
    if (Number.isFinite(castRank) && castRank > 0) return 2 * castRank;
    return Number.isFinite(actorLevel) ? actorLevel : 1;
};

//Degrees the target improves by: 1 when it outranks the effect, 0 otherwise
export function incapacitationShift({ incapacitation, castRank, actorLevel, targetLevel }) {
    if (!incapacitation || !Number.isFinite(targetLevel)) return 0;
    return targetLevel > incapacitationCeiling(castRank, actorLevel) ? 1 : 0;
}
