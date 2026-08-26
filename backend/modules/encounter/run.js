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
import { combatantsFor } from "./combatant.js";

//A run that spends more than this on one turn is looping rather than fighting
const MAX_ACTIONS_PER_TURN = 12;

/*
    How long a batch may spend before it hands back what it has. Phase 0 measured 20,000 lite resolves
    at 2.2 seconds, so the default 1000 runs finishes inside a couple of seconds and this is a ceiling
    on a pathological scenario rather than a limit anyone should meet.
*/
const DEFAULT_BUDGET_MS = 20000;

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

    Two options only a replay passes, and both are off in the hot loop. `trace` keeps the ordered list
    of what was done, which is the one thing an aggregate over a thousand runs never wants and a diff
    against one played fight is entirely made of. `pinFor` is asked, before each action, what degree
    that action came to in the fight being replayed, so the dice stop being a reason two fights differ.
*/
export function runOnce({ scenario, combatants, plansBySlot, catalogsBySlot, runIndex = 0, trace = false, pinFor = null }) {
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
        //Keyed by slot and line together (see plan/select.js lineKey): a bare line id is not unique
        lineFirings: {},
        //Per line, how many of its rolls came to each degree: whether it fired and whether it landed
        lineOutcomes: {},
        passedOver: {},
        conditionLandings: [],
        assumptionDraws: {},
        //Only a replay asks for this: an ordered list is what a diff is made of and what a mean is not
        ...(trace ? { trace: [] } : {}),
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
                assumptions: scenario.assumptions, rng, round, runIndex,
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
                    (record.passedOver[chosen.key] ??= { spent: 0, illegal: 0, guardFailed: 0, unanswered: 0 }).illegal += 1;
                    break;
                }

                /*
                    The degree this action came to in the fight being replayed, if there is one. Asked
                    per action rather than written onto the plan, because the plan is the thing under
                    test and a pin written into it would be a plan nobody authored.
                */
                const pin = pinFor?.({
                    actorId, slotId: slotOf(actor), round, actionIndex: spent,
                    line: chosen.line, targets: chosen.targets,
                }) ?? null;

                const taken = takeAction({
                    state, actor, line: chosen.line, module: chosen.module, targets: chosen.targets,
                    runIndex, actionIndex: spent, pin,
                });
                if (!taken.took) break;

                live = taken.combatants;
                record.lineFirings[chosen.key] = (record.lineFirings[chosen.key] ?? 0) + 1;

                record.trace?.push({
                    round, actorId, slotId: slotOf(actor), lineId: chosen.line.id, key: chosen.key,
                    action: chosen.line.action, answers: chosen.line.answers ?? {},
                    targetSlotIds: chosen.targets.map(t => slotOf(t)),
                    pinnedTo: pin ?? chosen.line.pin ?? null,
                    outcomes: taken.events[0]?.outcomes ?? {},
                });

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
                    for (const landing of event.landed ?? []) {
                        record.conditionLandings.push({ ...landing, slotId: slotOf(actor), lineId: chosen.line.id, round });
                    }
                    for (const degree of Object.values(event.outcomes ?? {})) {
                        const counts = (record.lineOutcomes[chosen.key] ??= {});
                        counts[degree] = (counts[degree] ?? 0) + 1;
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
    /*
        Who did not walk away. Damage taken saturates at a creature's own hit points, because a dead
        hero stops taking damage, so a damage-taken figure means nothing without the count of runs it
        was censored in.
    */
    record.downed = live.filter(c => isOut(c, outRule)).map(c => c.id);

    //Sets do not survive a JSON response, and nothing downstream reads them
    record.finalCombatants = live.map(({ _firedThisTurn, _firedThisEncounter, ...rest }) => rest);
    return record;
}

//The largest thing a record holds, and nothing in an aggregate reads it
const withoutFinalState = ({ finalCombatants, ...rest }) => rest;

/*
    The scenario, run as many times as it asked for.

    Runs are independent, which is the property everything else here leans on: a batch can stop early
    and still mean something, because 640 runs is a smaller sample rather than a wrong one. So the
    budget hands back what finished and says how many, instead of failing the request or quietly
    clamping what was asked for.
*/
export function runScenario({
    scenario, charactersById, catalogsBySlot, budgetMs = DEFAULT_BUDGET_MS, keepRun = null,
}) {
    const plansBySlot = Object.fromEntries(
        [...(scenario.heroes ?? []), ...(scenario.foes ?? [])].map(slot => [slot.id, slot.plan ?? { lines: [] }]),
    );

    const { missing } = combatantsFor({ scenario, charactersById });
    if (missing.length) return { records: [], kept: null, failures: [], ran: 0, asked: scenario.runs, missing, elapsedMs: 0 };

    const started = Date.now();
    const records = [];
    const failures = [];
    let kept = null;

    for (let runIndex = 0; runIndex < scenario.runs; runIndex++) {
        if (Date.now() - started > budgetMs) break;

        /*
            Fresh creatures per run rather than one set reset between them. A run starting from the
            last run's leftovers is a fight nobody asked for, and it would read as a correct one.
        */
        const { combatants } = combatantsFor({ scenario, charactersById });

        try {
            const record = runOnce({ scenario, combatants, plansBySlot, catalogsBySlot, runIndex });
            //Kept whole only for the run someone asked to look at, summarised for the other 999
            if (runIndex === keepRun) kept = record;
            records.push(withoutFinalState(record));
        } catch (err) {
            //Named rather than dropped: a sample quietly missing its worst runs is a flattering lie
            failures.push({ runIndex, message: err.message });
        }
    }

    return {
        records, kept, failures, missing: [],
        ran: records.length,
        asked: scenario.runs,
        elapsedMs: Date.now() - started,
    };
}
