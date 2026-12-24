import { pathfinder as rules } from "./pathfinder/pathfinder.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { ActionOutcome, ChosenAction, FindOutcome } from "./outcomes.ts";

export interface UsualAttack extends ChosenAction {
    times: number;
    targetId: string;
}

export type Usual = Record<string, UsualAttack | undefined>;

export interface LedgerEntry {
    on: string;
    amount: number;
}

interface Way {
    chance: number;
    spent: string[];
}

interface UsualTurn {
    combatants: Combatant[];
    actorId: string;
    usual: Usual;
    outcomes: FindOutcome;
    ledger: LedgerEntry[];
}

export interface Timeline {
    combatants: Combatant[];
    order: string[];
    lastOfRound: string | undefined;
    round: number;
    usual: Usual;
    outcomes: FindOutcome;
    heroActs?: boolean;
}

const TURNS = 3;

function splitBySpent(ways: Way[], outcomeFor: (spent: string[]) => ActionOutcome | null) {
    const next = new Map<string, Way>();
    let damage = 0;
    for (const { chance, spent } of ways) {
        for (const degree of outcomeFor(spent)?.perTarget[0]?.degrees ?? []) {
            damage += chance * degree.chance * degree.damage;
            const after = [...new Set([...spent, ...degree.spends])].sort();
            const key = after.join("|");
            next.set(key, { chance: (next.get(key)?.chance ?? 0) + chance * degree.chance, spent: after });
        }
    }
    return { damage, ways: [...next.values()].filter(w => w.chance > 0) };
}

function usualAttacks({ combatants, actorId, usual, outcomes, ledger }: UsualTurn): Combatant[] {
    const action = usual[actorId];
    const find = (id: string) => state.find(c => c.id === id);
    let state = combatants;
    let ways: Way[] = [{ chance: 1, spent: find(actorId)?.spentRiders ?? [] }];

    for (let i = 0; action && i < action.times; i++) {
        const actor = find(actorId);
        const target = find(action.targetId);
        if (!actor || !target || rules.isOutOfFight(target) || rules.cannotAttack(actor)) break;

        const outcomeFor = (spent: string[]) => outcomes({ actor: { ...actor, spentRiders: spent }, targets: [target], action });
        const outcome = outcomeFor(ways[0]?.spent ?? []);
        if (!outcome || outcome.cost > rules.actionsLeft(actor)) break;

        const split = splitBySpent(ways, outcomeFor);
        ways = split.ways;
        ledger.push({ on: target.id, amount: split.damage });
        state = rules.takeAction(state, actor, outcome);
    }
    return state;
}

export function play({ combatants, order, lastOfRound, round, usual, outcomes, heroActs = true }: Timeline): LedgerEntry[] {
    const ledger: LedgerEntry[] = [];
    const down = new Set(combatants.filter(rules.isOutOfFight).map(c => c.id));
    let state = combatants;
    let currentRound = round;

    for (let turn = 1; turn <= TURNS; turn++) {
        for (const actorId of order) {
            const heroFirst = turn === 1 && actorId === order[0];
            if (!down.has(actorId)) {
                if (!heroFirst) state = rules.beginTurn({ combatants: state, actorId, round: currentRound, turn, order });
                if (!heroFirst || heroActs) state = usualAttacks({ combatants: state, actorId, usual, outcomes, ledger });
                state = rules.finishTurn({ combatants: state, actorId, round: currentRound, ledger });
            }
            if (actorId === lastOfRound) {
                currentRound++;
                state = rules.finishRound(state);
            }
        }
    }
    return ledger;
}
