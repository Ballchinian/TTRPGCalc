export interface Scored {
    total: number;
    totalWithinHealth: number;
    gainPerAttack: number;
    attacksHelped: number;
    area: boolean;
    direct: number;
    targets: number;
}

interface CatchUp {
    by: "attacks" | "targets";
    has: number;
    needed: number;
}

export interface Verdict {
    winner: 0 | 1 | null;
    difference: number | null;
    winnerWithinHealth: 0 | 1 | null;
    catchUp: CatchUp | null;
}

const LEVEL_WITHIN = 0.05;

//Floating point error would otherwise round a whole number up to the next one
const ROUNDING_SLACK = 1e-9;

function winnerBy(first: Scored, second: Scored, field: "total" | "totalWithinHealth"): 0 | 1 | null {
    const a = first[field];
    const b = second[field];
    if (Math.abs(a - b) <= LEVEL_WITHIN) return null;
    return a > b ? 0 : 1;
}

function catchUpFor(loser: Scored, winner: Scored): CatchUp | null {
    const count = (by: CatchUp["by"], has: number, each: number): CatchUp => ({
        by, has, needed: has + Math.max(1, Math.ceil((winner.total - loser.total) / each - ROUNDING_SLACK)),
    });
    if (loser.gainPerAttack > 0) return count("attacks", loser.attacksHelped, loser.gainPerAttack);
    if (loser.area && loser.direct > 0) return count("targets", loser.targets, loser.direct / loser.targets);
    return null;
}

export function compareOptions([first, second]: (Scored | null)[]): Verdict {
    if (!first || !second) return { winner: null, difference: null, winnerWithinHealth: null, catchUp: null };
    const winner = winnerBy(first, second, "total");
    return {
        winner,
        difference: Math.abs(first.total - second.total),
        winnerWithinHealth: winnerBy(first, second, "totalWithinHealth"),
        catchUp: winner === null ? null : winner === 0 ? catchUpFor(second, first) : catchUpFor(first, second),
    };
}
