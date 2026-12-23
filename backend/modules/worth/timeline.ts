import {
    endTurn, expiryOf, regainActions, spendActions, syncOffGuard, takeObviousAction, tickRoundDurations,
} from "../encounter/turn.ts";
import { actionsLeft, isOutOfFight } from "../encounter/legality.ts";
import { applyDamageModifiers } from "../resolveActionHelper/damageModifiers.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { chanceToPass, type ActionOutcome, type ChosenAction, type FindOutcome } from "./outcomes.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { AppliedCondition, Side } from "../../types/condition.ts";

export interface UsualAttack extends ChosenAction {
    times: number;
    targetId: string;
}

export type Usual = Record<string, UsualAttack | undefined>;

export type LedgerEntry =
    | { kind: "attack"; key: string; by: Side; on: string; amount: number }
    | { kind: "persistent"; on: string; amount: number };

interface Turn {
    combatants: Combatant[];
    actorId: string;
}

interface Way {
    chance: number;
    spent: string[];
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

export const TURNS = 3;

const RECOVERY_DC = 15;

//burn averages recovery itself, so the engine's own recovery roll must never succeed
const NEVER_RECOVERS = { for: () => ({ d20: () => 1 }) };

const byId = (combatants: Combatant[], id: string) => combatants.find(c => c.id === id) ?? null;
const change = (combatants: Combatant[], id: string, fn: (c: Combatant) => Combatant) => combatants.map(c => (c.id === id ? fn(c) : c));
const keepEffects = (char: Combatant, keep: (e: AppliedCondition) => boolean) => syncOffGuard({ ...char, effects: (char.effects ?? []).filter(keep) });

export const cannotAttack = (char: Combatant) => (char.effects ?? []).some(e => effectModules[e.slug]?.cannotAttack);

function tickOwnRounds(char: Combatant, isOwner: (id: string | undefined) => boolean) {
    const mine = (e: AppliedCondition) => e.duration?.type === "rounds" && isOwner(e.source?.appliedBy?.id);
    return syncOffGuard({
        ...char,
        effects: (char.effects ?? []).flatMap(e => (mine(e) ? tickRoundDurations([e]) : [e])),
    });
}

function standUp(char: Combatant): Combatant {
    if (!(char.effects ?? []).some(e => e.slug === "prone") || cannotAttack(char) || actionsLeft(char) === 0) return char;
    const standing = keepEffects(char, e => e.slug !== "prone");
    return spendActions({ combatants: [standing], actorId: char.id, cost: 1 }).combatants[0] ?? standing;
}

export function beginTurn(
    { combatants, actorId, round, turn, order }: Turn & { round: number; turn: number; order: string[] },
): Combatant[] {
    const isOwner = (id: string | undefined) => id === actorId || (actorId === order[0] && !(id && order.includes(id)));
    const running = combatants.map(c => {
        const kept = keepEffects(c, e => expiryOf(e, { charId: c.id, actorId, round }) !== "start");
        return turn > 1 ? tickOwnRounds(kept, isOwner) : kept;
    });
    return change(running, actorId, c => {
        const ready = { ...regainActions(c), mapAttacks: 0, spentRiders: [] };
        //The hero's first turn is the choice being compared, so none of it is spent standing up
        return turn === 1 && actorId === order[0] ? ready : standUp(ready);
    });
}

export function consume(combatants: Combatant[], actorId: string, outcome: ActionOutcome, held: string[]): Combatant[] {
    const { combatants: seen } = takeObviousAction({ combatants, actorId, instanceIds: held });
    const actorDone = change(seen, actorId, c => ({
        ...keepEffects(c, e => !outcome.consumesOnActor.includes(e.slug)),
        mapAttacks: outcome.mapAttacks,
    }));
    return outcome.consumesOnTargets.reduce(
        (all, { targetId, slug }) => change(all, targetId, c => ({ ...c, effects: c.effects.filter(e => e.slug !== slug) })),
        actorDone,
    );
}

export const obviousInstances = (char: Combatant): string[] =>
    (char.effects ?? []).flatMap(e => (e.endsOnObviousAction && e.source?.instanceId ? [e.source.instanceId] : []));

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

export function usualAttacks({ combatants, actorId, turn, usual, outcomes, ledger }: Turn & {
    turn: number; usual: Usual; outcomes: FindOutcome; ledger: LedgerEntry[];
}): Combatant[] {
    const action = usual[actorId];
    let state = combatants;
    let ways: Way[] = [{ chance: 1, spent: byId(state, actorId)?.spentRiders ?? [] }];

    for (let i = 0; action && i < action.times; i++) {
        const actor = byId(state, actorId);
        const target = byId(state, action.targetId);
        if (!actor || !target || isOutOfFight(target) || cannotAttack(actor)) break;

        const outcomeFor = (spent: string[]) => outcomes({ actor: { ...actor, spentRiders: spent }, targets: [target], action });
        const outcome = outcomeFor(ways[0]?.spent ?? []);
        if (!outcome || outcome.cost > actionsLeft(actor)) break;

        const split = splitBySpent(ways, outcomeFor);
        ways = split.ways;
        ledger.push({ kind: "attack", key: `${turn}:${actorId}:${i}`, by: actor.side, on: target.id, amount: split.damage });
        const spent = spendActions({ combatants: state, actorId, cost: outcome.cost }).combatants;
        state = consume(spent, actorId, outcome, obviousInstances(actor));
    }
    return state;
}

function burn(char: Combatant, ledger: LedgerEntry[]): Combatant {
    const effects = (char.effects ?? []).map(e => {
        if (!e.slug.startsWith("persistent ") || !(e.value > 0)) return e;
        const type = e.damageType ?? e.slug.replace("persistent ", "");
        const stillBurning = e.stillBurning ?? 1;
        ledger.push({ kind: "persistent", on: char.id, amount: stillBurning * applyDamageModifiers(e.value, type, char) });
        const recovery = e.duration?.type === "flatCheck" ? chanceToPass(e.duration.dc ?? RECOVERY_DC) : 0;
        return { ...e, stillBurning: stillBurning * (1 - recovery) };
    });
    return { ...char, effects };
}

export function finishTurn({ combatants, actorId, round, ledger }: Turn & { round: number; ledger: LedgerEntry[] }): Combatant[] {
    const burned = change(combatants, actorId, c => burn(c, ledger));
    const expired = burned.map(c => keepEffects(c, e => expiryOf(e, { charId: c.id, actorId, round }) !== "end"));
    return endTurn({ combatants: expired, round, actorId, rng: NEVER_RECOVERS }).combatants;
}

export function play({ combatants, order, lastOfRound, round, usual, outcomes, heroActs = true }: Timeline): LedgerEntry[] {
    const ledger: LedgerEntry[] = [];
    const down = new Set(combatants.filter(isOutOfFight).map(c => c.id));
    let state = combatants;
    let currentRound = round;

    for (let turn = 1; turn <= TURNS; turn++) {
        for (const actorId of order) {
            const heroFirst = turn === 1 && actorId === order[0];
            if (!down.has(actorId)) {
                if (!heroFirst) state = beginTurn({ combatants: state, actorId, round: currentRound, turn, order });
                if (!heroFirst || heroActs) state = usualAttacks({ combatants: state, actorId, turn, usual, outcomes, ledger });
                state = finishTurn({ combatants: state, actorId, round: currentRound, ledger });
            }
            if (actorId === lastOfRound) {
                currentRound++;
                state = state.map(c => keepEffects(c, e => e.duration?.type !== "endOfRound"));
            }
        }
    }
    return ledger;
}
