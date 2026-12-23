/*
    Three turns of everyone repeating what they usually do, with exact averages in place of dice.

    A usual attack adds its average damage and never leaves a condition, so there is only ever one line
    to follow however many attacks are made. Conditions already there step down and run out on the
    engine's own rules, and nobody dies.
*/

import {
    endTurn, expiryOf, regainActions, spendActions, syncOffGuard, takeObviousAction, tickRoundDurations,
} from "../encounter/turn.js";
import { actionsLeft, isOutOfFight } from "../encounter/legality.js";
import { applyDamageModifiers } from "../resolveActionHelper/actionResolution.js";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { chanceToPass } from "./outcomes.js";

export const TURNS = 3;

const RECOVERY_DC = 15;

//Recovery is averaged here, so the roll the engine makes must never end the condition itself
const NEVER_RECOVERS = { for: () => ({ d20: () => 1 }) };

const byId = (combatants, id) => combatants.find(c => c.id === id) ?? null;
const change = (combatants, id, fn) => combatants.map(c => (c.id === id ? fn(c) : c));
const keepEffects = (char, keep) => syncOffGuard({ ...char, effects: (char.effects ?? []).filter(keep) });

export const cannotAttack = (char) => (char.effects ?? []).some(e => effectModules[e.slug]?.cannotAttack);

//A condition counted in rounds loses one as its caster's turn comes round again
function tickOwnRounds(char, isOwner) {
    const mine = (e) => e.duration?.type === "rounds" && isOwner(e.source?.appliedBy?.id);
    return syncOffGuard({
        ...char,
        effects: (char.effects ?? []).flatMap(e => (mine(e) ? tickRoundDurations([e]) : [e])),
    });
}

function standUp(char) {
    if (!(char.effects ?? []).some(e => e.slug === "prone") || cannotAttack(char) || actionsLeft(char) === 0) return char;
    const standing = keepEffects(char, e => e.slug !== "prone");
    return spendActions({ combatants: [standing], actorId: char.id, cost: 1 }).combatants[0];
}

export function beginTurn({ combatants, actorId, round, turn, order }) {
    const isOwner = (id) => id === actorId || (actorId === order[0] && !order.includes(id));
    const running = combatants.map(c => {
        const kept = keepEffects(c, e => expiryOf(e, { charId: c.id, actorId, round }) !== "start");
        return turn > 1 ? tickOwnRounds(kept, isOwner) : kept;
    });
    return change(running, actorId, c => {
        const ready = { ...regainActions(c), mapAttacks: 0, spentRiders: [] };
        //What the hero does on their first turn is the question being asked, so nothing is spent for them
        return turn === 1 && actorId === order[0] ? ready : standUp(ready);
    });
}

//Conditions and off-guards bought for one Strike go with it, hit or miss
export function consume(combatants, actorId, outcome, held) {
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

export const obviousInstances = (char) =>
    (char.effects ?? []).filter(e => e.endsOnObviousAction).map(e => e.source?.instanceId).filter(Boolean);

/*
    A once-per-turn rider is spent by the Strike that lands, so whether the next one still has it is a
    chance. Each entry is one way the turn could have gone so far, by what has been spent.
*/
function splitBySpent(ways, outcomeFor) {
    const next = new Map();
    let damage = 0;
    for (const { chance, spent } of ways) {
        for (const degree of outcomeFor(spent).perTarget[0].degrees) {
            damage += chance * degree.chance * degree.damage;
            const after = [...new Set([...spent, ...degree.spends])].sort();
            const key = after.join("|");
            next.set(key, { chance: (next.get(key)?.chance ?? 0) + chance * degree.chance, spent: after });
        }
    }
    return { damage, ways: [...next.values()].filter(w => w.chance > 0) };
}

export function usualAttacks({ combatants, actorId, turn, usual, outcomes, ledger }) {
    const action = usual[actorId];
    let state = combatants;
    let ways = [{ chance: 1, spent: byId(state, actorId).spentRiders ?? [] }];

    for (let i = 0; action && i < action.times; i++) {
        const actor = byId(state, actorId);
        const target = byId(state, action.targetId);
        if (!target || isOutOfFight(target) || cannotAttack(actor)) break;

        const outcomeFor = (spent) => outcomes({ actor: { ...actor, spentRiders: spent }, targets: [target], action });
        const outcome = outcomeFor(ways[0].spent);
        if (!outcome || outcome.cost > actionsLeft(actor)) break;

        const split = splitBySpent(ways, outcomeFor);
        ways = split.ways;
        ledger.push({ kind: "attack", key: `${turn}:${actorId}:${i}`, by: actor.side, on: target.id, amount: split.damage });
        const spent = spendActions({ combatants: state, actorId, cost: outcome.cost }).combatants;
        state = consume(spent, actorId, outcome, obviousInstances(actor));
    }
    return state;
}

function burn(char, ledger) {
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

export function finishTurn({ combatants, actorId, round, ledger }) {
    const burned = change(combatants, actorId, c => burn(c, ledger));
    const expired = burned.map(c => keepEffects(c, e => expiryOf(e, { charId: c.id, actorId, round }) !== "end"));
    return endTurn({ combatants: expired, round, actorId, rng: NEVER_RECOVERS }).combatants;
}

/*
    Plays on from the hero's first turn, whose option has already been applied to `combatants`. `order`
    starts at the hero; `lastOfRound` is whoever acts before the round turns over. Returns every bit of
    damage as { kind, on, amount }, with who dealt it when it was an attack.
*/
export function play({ combatants, order, lastOfRound, round, usual, outcomes, heroActs = true }) {
    const ledger = [];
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
