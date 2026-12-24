import { compareWorth, type Comparison } from "./worth.ts";
import { LEVEL_WITHIN } from "./verdict.ts";
import type { Usual, UsualAttack } from "./timeline.ts";

type Side = 0 | 1;

export type Flip =
    | { by: "enemies"; has: number; needed: number }
    | { by: "attacks"; who: string[]; times: number };

export interface Flips {
    flip: Flip | null;
    holds: Flip["by"][];
}

interface Answered {
    fight: Comparison;
    winner: Side;
    result: ReturnType<typeof compareWorth>;
}

const NOTHING: Flips = { flip: null, holds: [] };

const oneOf = (length: number) => Array.from({ length }, (_, i) => i + 1);

//More attacks a turn are tried before fewer, each starting from the smallest change to a usual turn
const attackChanges = (most: number) => [
    ...oneOf(most).slice(1).map(times => ({ times, changes: (now: number) => now < times })),
    ...oneOf(most).slice(0, -1).reverse().map(times => ({ times, changes: (now: number) => now > times })),
];

const other = (side: Side): Side => (side === 0 ? 1 : 0);

function hitting(fight: Comparison, side: Side, targetIds: string[]) {
    return compareWorth({ ...fight, options: fight.options.map((o, i) => (i === side ? { ...o, targetIds } : o)) });
}

function fewerEnemies({ fight, winner }: Answered, enemies: string[], allies: string[]): Flips {
    if (enemies.length < 2) return NOTHING;
    const alone = enemies
        .map(id => ({ id, result: hitting(fight, winner, [...allies, id]) }))
        .sort((a, b) => (b.result.options[winner]?.total ?? 0) - (a.result.options[winner]?.total ?? 0));

    for (let needed = enemies.length - 1; needed > 0; needed--) {
        const best = alone.slice(0, needed).map(({ id }) => id);
        if (hitting(fight, winner, [...allies, ...best]).winner === other(winner)) {
            return { flip: { by: "enemies", has: enemies.length, needed }, holds: [] };
        }
    }
    return { flip: null, holds: alone.every(({ result }) => result.winner === winner) ? ["enemies"] : [] };
}

function moreEnemies({ fight, winner, result }: Answered, has: number): Flips {
    const loser = result.options[other(winner)];
    const each = loser && has > 0 ? (loser.direct + loser.setUp) / has : 0;
    if (each <= 0) return NOTHING;
    const needed = has + Math.floor(((result.difference ?? 0) + LEVEL_WITHIN) / each) + 1;
    return needed <= fight.rules.mostEnemies ? { flip: { by: "enemies", has, needed }, holds: [] } : NOTHING;
}

function byEnemies(answered: Answered): Flips {
    const { fight, winner, result } = answered;
    const areas = ([0, 1] as const).filter(side => result.options[side]?.area);
    const [area] = areas;
    if (area === undefined || areas.length > 1) return NOTHING;

    const foes = new Set(fight.combatants.filter(c => c.side === "foe").map(c => c.id));
    const hit = fight.options[area]?.targetIds ?? [];
    const enemies = hit.filter(id => foes.has(id));
    return area === winner
        ? fewerEnemies(answered, enemies, hit.filter(id => !foes.has(id)))
        : moreEnemies(answered, enemies.length);
}

function byAttacks({ fight, winner, result }: Answered): Flips {
    const most = new Map(fight.combatants.filter(c => c.side === "hero").map(c => [c.id, fight.rules.mostAttacksPerTurn(c)]));
    const attacking = Object.entries(fight.usual ?? {})
        .flatMap(([id, usual]): [string, UsualAttack][] => (usual && usual.times > 0 && most.has(id) ? [[id, usual]] : []));

    const replays = attackChanges(Math.max(0, ...most.values())).flatMap(({ times, changes }) => {
        const changed = attacking.filter(([id, attack]) => changes(attack.times) && times <= (most.get(id) ?? 0));
        if (changed.length === 0) return [];
        const usual: Usual = { ...fight.usual, ...Object.fromEntries(changed.map(([id, attack]) => [id, { ...attack, times }])) };
        return [{ who: changed.map(([id]) => id), times, replay: compareWorth({ ...fight, usual }) }];
    });
    const flipped = replays.find(({ replay }) => replay.winner === other(winner));
    if (flipped) return { flip: { by: "attacks", who: flipped.who, times: flipped.times }, holds: [] };
    const matters = replays.some(({ replay }) => Math.abs((replay.difference ?? 0) - (result.difference ?? 0)) > LEVEL_WITHIN);
    return { flip: null, holds: matters ? ["attacks"] : [] };
}

export function whatFlips(fight: Comparison): Flips | null {
    const result = compareWorth(fight);
    if (result.winner === null) return null;
    const answered = { fight, winner: result.winner, result };
    const enemies = byEnemies(answered);
    if (enemies.flip) return enemies;
    const attacks = byAttacks(answered);
    return { flip: attacks.flip, holds: attacks.flip ? [] : [...enemies.holds, ...attacks.holds] };
}
