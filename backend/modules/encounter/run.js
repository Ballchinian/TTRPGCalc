/*
    One run of a scenario: a fight played out with the plan answering the questions instead of a person.

    Same engine, same rules, same characters as the simulator. What differs is who answers and how many
    times the fight happens, which is the whole of what plan mode is.

    The structure is deliberately flat. A turn is: draw this turn's assumptions, then read the list for
    each action until nothing legal wants doing, then end the turn. There is no cursor into the plan and
    no state carried between actions except the fight itself, which is what makes a thousand divergent
    runs of the same plan a coherent thing to ask for.
*/

import { roundStreams, PURPOSES, slotOf } from "./rng.js";
import { startTurn, endTurn, endRound } from "./turn.js";
import { isOut, isOver, outcomeOf, OUT_RULES } from "./outcome.js";
import { selectLine } from "./plan/select.js";
import { takeAction } from "./act.js";
import { drawForTurn, canReach } from "./assumptions.js";

//A run that spends more than this on one turn is looping rather than fighting
const MAX_ACTIONS_PER_TURN = 12;

/*
    Initiative. Rolled per run off its own stream, or fixed by the scenario for anyone holding the
    order still. PF2e breaks a tie by side: a foe tied with a PC acts first.
*/
function rollInitiative(combatants, { rng, initiative }) {
    if (initiative?.mode === "fixed" && initiative.order?.length) {
        const rank = new Map(initiative.order.map((slotId, i) => [slotId, i]));
        return [...combatants].sort((a, b) => (rank.get(slotOf(a)) ?? 99) - (rank.get(slotOf(b)) ?? 99));
    }
    const rolled = combatants.map(c => ({
        c,
        total: (rng ? rng.for(slotOf(c), PURPOSES.INITIATIVE).d20() : Math.floor(Math.random() * 20) + 1)
            + (c.stats?.perception ?? 0),
    }));
    rolled.sort((a, b) => (b.total - a.total) || (a.c.side === "foe" ? -1 : 1));
    return rolled.map(r => r.c);
}

const planFor = (plansBySlot, combatant) => plansBySlot[slotOf(combatant)] ?? { lines: [] };

/*
    One fight. `runIndex` addresses the dice, so the same scenario at the same seed replays exactly and
    two scenarios at the same seed share their rolls where they overlap.
*/
export function runOnce({ scenario, combatants, plansBySlot, catalogsBySlot, runIndex = 0 }) {
    const outRule = scenario.outRule ?? OUT_RULES.ZERO_HP;
    const roundCap = scenario.roundCap ?? 10;

    let round = 1;
    let rng = roundStreams(scenario.seed, runIndex, round);
    let live = combatants.map(c => ({
        ...c,
        _firedThisEncounter: new Set(),
        _firedThisTurn: new Set(),
    }));

    const order = rollInitiative(live, { rng, initiative: scenario.initiative }).map(c => c.id);

    const record = {
        runIndex,
        rounds: 0,
        //Capped at what the target had left: who did the killing
        damageByActor: {},
        //Uncapped: how hard the build actually hits, which overkill would otherwise hide
        rawDamageByActor: {},
        damageTakenByActor: {},
        lineFirings: {},
        passedOver: {},
        conditionLandings: [],
        assumptionDraws: {},
    };
    //Read by the targeting rules that ask what the fight has done so far
    const damageByActor = {};
    const lastAttackerOf = {};

    while (round <= roundCap) {
        for (const actorId of order) {
            const acting = live.find(c => c.id === actorId);
            if (!acting || isOut(acting, outRule)) continue;
            if (isOver(live, outRule)) break;

            const started = startTurn({
                combatants: live, round, actorId,
                settings: { autoDecrementConditions: true },
            });
            live = started.combatants;

            //This turn's board, drawn once and held for the turn
            const turnDraw = drawForTurn({
                combatants: live, actor: live.find(c => c.id === actorId),
                assumptions: scenario.assumptions, rng, round,
            });
            live = turnDraw.combatants;
            (record.assumptionDraws[actorId] ??= []).push(turnDraw.drawn);

            let actor = live.find(c => c.id === actorId);
            actor._firedThisTurn = new Set();

            for (let spent = 0; spent < MAX_ACTIONS_PER_TURN; spent++) {
                actor = live.find(c => c.id === actorId);
                if (!actor || isOut(actor, outRule)) break;
                if ((actor.actionsRemaining ?? []).filter(Boolean).length === 0) break;
                if (isOver(live, outRule)) break;

                const state = {
                    combatants: live, round, rng, outRule, damageByActor, lastAttackerOf,
                };
                const chosen = selectLine({
                    plan: planFor(plansBySlot, actor), state, actor,
                    catalog: catalogsBySlot[slotOf(actor)],
                    passedOver: record.passedOver,
                });
                //Nothing legal wants doing, so the turn ends with actions in hand
                if (!chosen) break;

                /*
                    A melee line whose target is out of reach this turn is passed over the same way an
                    illegal one is, so the plan's own fallback picks it up. This is the cost Tumble
                    Through never paid when there was no board at all.
                */
                if (!canReach(turnDraw.drawn, chosen.module)) {
                    (record.passedOver[chosen.line.id] ??= { spent: 0, illegal: 0, guardFailed: 0, unanswered: 0 }).illegal += 1;
                    break;
                }

                const taken = takeAction({
                    state, actor, line: chosen.line, module: chosen.module, targets: chosen.targets,
                    runIndex, actionIndex: spent,
                });
                if (!taken.took) break;

                live = taken.combatants;
                record.lineFirings[chosen.line.id] = (record.lineFirings[chosen.line.id] ?? 0) + 1;

                for (const event of taken.events) {
                    for (const [targetId, dealt] of Object.entries(event.damage)) {
                        if (dealt <= 0) continue;
                        damageByActor[actorId] = (damageByActor[actorId] ?? 0) + dealt;
                        record.damageByActor[actorId] = damageByActor[actorId];
                        record.damageTakenByActor[targetId] = (record.damageTakenByActor[targetId] ?? 0) + dealt;
                        lastAttackerOf[targetId] = actorId;
                    }
                    //Uncapped, so a build is not scored by how neatly its damage fitted the target
                    for (const [, put] of Object.entries(event.rawDamage ?? {})) {
                        if (put > 0) record.rawDamageByActor[actorId] = (record.rawDamageByActor[actorId] ?? 0) + put;
                    }
                }

                //`once` is the one thing the single list needs that a two-half plan got for free
                const fired = live.find(c => c.id === actorId);
                if (fired) {
                    fired._firedThisTurn = new Set([...(actor._firedThisTurn ?? []), chosen.line.id]);
                    fired._firedThisEncounter = new Set([...(actor._firedThisEncounter ?? []), chosen.line.id]);
                }
            }

            const ended = endTurn({ combatants: live, round, actorId, rng });
            live = ended.combatants;

            if (isOver(live, outRule)) break;
        }

        record.rounds = round;
        if (isOver(live, outRule)) break;

        const rounded = endRound({ combatants: live, round, rng });
        live = rounded.combatants;
        round = rounded.round;
        //A fresh set of streams per round, so a divergence cannot reach across a round boundary
        rng = roundStreams(scenario.seed, runIndex, round);
    }

    record.outcome = outcomeOf({ combatants: live, round: round + (isOver(live, outRule) ? 0 : 1), roundCap, outRule });
    if (record.outcome === "ongoing") record.outcome = "unfinished";
    record.conditionLandings = live.flatMap(c => (c.effects ?? [])
        .filter(e => e.source?.appliedBy)
        .map(e => ({ slug: e.slug, appliedBy: e.source.appliedBy.id, appliedByAction: e.source.appliedByAction, round: e.source.appliedRound })));

    //Sets do not survive a JSON response, and nothing downstream reads them
    record.finalCombatants = live.map(({ _firedThisTurn, _firedThisEncounter, ...rest }) => rest);
    return record;
}
