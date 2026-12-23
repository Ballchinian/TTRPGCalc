//Closer than this and the two are called level
const LEVEL_WITHIN = 0.05;

//Keeps a whole number from being pushed to the next one by the last bits of a float
const ROUNDING_SLACK = 1e-9;

function winnerBy(options, field) {
    const [a, b] = options.map(o => o[field]);
    if (Math.abs(a - b) <= LEVEL_WITHIN) return null;
    return a > b ? 0 : 1;
}

/*
    What the losing option would need to draw level, as a count the player can hold against their own
    party: more attacks on the enemy it weakened, or more enemies under its area.
*/
function catchUpFor(loser, winner) {
    const count = (by, has, each) => ({
        by, has, needed: has + Math.max(1, Math.ceil((winner.total - loser.total) / each - ROUNDING_SLACK)),
    });
    if (loser.gainPerAttack > 0) return count("attacks", loser.attacksHelped, loser.gainPerAttack);
    if (loser.area && loser.direct > 0) return count("targets", loser.targets, loser.direct / loser.targets);
    return null;
}

export function compareOptions(options) {
    if (options.some(o => !o)) return { winner: null, difference: null, winnerWithinHealth: null, catchUp: null };
    const winner = winnerBy(options, "total");
    return {
        winner,
        difference: Math.abs(options[0].total - options[1].total),
        winnerWithinHealth: winnerBy(options, "totalWithinHealth"),
        catchUp: winner === null ? null : catchUpFor(options[1 - winner], options[winner]),
    };
}
