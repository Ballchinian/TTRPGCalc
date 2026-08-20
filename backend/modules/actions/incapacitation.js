/*
    The incapacitation trait. A creature more than twice the rank of the effect improves whatever it
    rolled by one degree, which is what stops a 1st-rank sleep from dropping a boss. A monster ability
    carries no rank, so PF2e reads half the creature's level as one, which is the fallback here when
    an action has the trait without being a spell.
*/

//The rank the trait is weighed against: the spell's cast rank, or half the actor's level for anything else
export const incapacitationRank = (castRank, actorLevel) => {
    if (Number.isFinite(castRank) && castRank > 0) return castRank;
    const level = Number.isFinite(actorLevel) ? actorLevel : 1;
    return Math.max(1, Math.ceil(level / 2));
};

//Degrees the target improves by: 1 when it outranks the effect, 0 otherwise
export function incapacitationShift({ incapacitation, castRank, actorLevel, targetLevel }) {
    if (!incapacitation || !Number.isFinite(targetLevel)) return 0;
    return targetLevel > 2 * incapacitationRank(castRank, actorLevel) ? 1 : 0;
}
