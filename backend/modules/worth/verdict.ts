export interface Scored {
    total: number;
    totalWithinHealth: number;
}

export interface Verdict {
    winner: 0 | 1 | null;
    difference: number | null;
    winnerWithinHealth: 0 | 1 | null;
}

export const LEVEL_WITHIN = 0.05;

function winnerBy(first: Scored, second: Scored, field: "total" | "totalWithinHealth"): 0 | 1 | null {
    const a = first[field];
    const b = second[field];
    if (Math.abs(a - b) <= LEVEL_WITHIN) return null;
    return a > b ? 0 : 1;
}

export function compareOptions([first, second]: (Scored | null)[]): Verdict {
    if (!first || !second) return { winner: null, difference: null, winnerWithinHealth: null };
    return {
        winner: winnerBy(first, second, "total"),
        difference: Math.abs(first.total - second.total),
        winnerWithinHealth: winnerBy(first, second, "totalWithinHealth"),
    };
}
