/*
    The turn loop, deliberately approximate. It is a product probe, not a correctness probe, so it
    runs the real resolver and the real class-feature pipeline and fakes everything around them.

    Real: resolveActionHelper in luck mode with lite, MAP and its penalty, the three action turn,
    panache granted by a bravado action and spent by a finisher, frightened's step down at the end of
    the frightened creature's turn, out of the fight at zero hit points, the round cap, seeded dice.

    Faked: fixed initiative, no persistent damage, no flat checks, no reactions, no condition
    hierarchy pass, and flanking as a flat two point circumstance penalty to AC drawn once per turn
    rather than an off-guard condition with a source ledger.

    None of the fakes touch what the four questions are asking, which is the test for whether a fake
    is allowed. Anything that turns out to matter is a finding, not a bug.
*/

import { resolveActionHelper } from "../../modules/resolveActionHelper/resolveActionHelper.js";
import { actionModules } from "../../modules/actions/actionModules/actionModules.js";
import { featureActions } from "../../modules/classFeatures/featureActions/featureActions.js";
import {
    injectGrants, injectStrikeRider, injectStrikeAugments, hydrateFeatureAction,
} from "../../modules/classFeatures/classFeatureResolution.js";
import { getStrikeRider, weaponMatchesFilter, actorHasFeatureAction } from "../../data/classFeatures.js";
import { WEAPONS } from "./fixtures.js";
import { roundStreams, slotOf, PURPOSES } from "../../modules/encounter/rng.js";
import { idFactory, runPrefix } from "../../modules/encounter/ids.js";

const BASE_ACTIONS = 3;
//Off-guard's penalty, which is what flanking buys (see manageOffGuard on the frontend)
const FLANK_AC_PENALTY = 2;
//A turn cannot spend more than this many actions, whatever the plan says. Catches a plan that loops.
const MAX_ACTIONS_PER_TURN = 8;

const traitSpendKey = (trait) => `trait:${trait}`;

/*
    What a line draws on, which is what decides whether two arms of a comparison share dice. planMode
    D4 splits the streams by purpose so that removing a Demoralize does not shift every attack roll
    after it; the probe carries the same split at the coarsest useful grain. A weapon line draws on
    "attack", anything else on "skill", the count restarts every round, and the address names the slot
    rather than the creature so a swashbuckler and a fighter standing in the same slot roll the same
    dice on the same swing.
*/


const isOut = (c) => (c.stats.currentHealth ?? 0) <= 0;
const actionsLeft = (c) => c.actionsRemaining.filter(Boolean).length;
const hasCondition = (c, slug) => (c.effects ?? []).some(e => e.slug === slug);
const conditionValue = (c, slug) => (c.effects ?? []).find(e => e.slug === slug)?.value ?? 0;

//--- targeting ---

function resolveTargets(line, state, actor) {
    const enemies = state.combatants.filter(c => c.side !== actor.side && !isOut(c));
    switch (line.targeting) {
        case "self":
            return [actor];
        case "lowestHP":
            return enemies.length ? [enemies.reduce((low, c) => c.stats.currentHealth < low.stats.currentHealth ? c : low)] : [];
        case "randomEnemy": {
            if (!enemies.length) return [];
            const roll = state.rng.for(slotOf(actor), PURPOSES.TARGET_PICK).next();
            return [enemies[Math.floor(roll * enemies.length)]];
        }
        case "allEnemies":
            return enemies;
        default:
            return enemies.length ? [enemies[0]] : [];
    }
}

//--- clauses ---

function clauseHolds(clause, state, actor, targets) {
    const subject = clause.subject === "target" ? targets[0] : actor;
    if (!subject) return false;
    switch (clause.test) {
        case "hasCondition":       return hasCondition(subject, clause.arg);
        case "lacksCondition":     return !hasCondition(subject, clause.arg);
        case "conditionAtLeast":   return conditionValue(subject, clause.arg) >= clause.value;
        case "mapIndexIs":         return (subject.mapAttacks ?? 0) === clause.value;
        case "mapIndexAtMost":     return (subject.mapAttacks ?? 0) <= clause.value;
        case "actionsLeftAtMost":  return actionsLeft(subject) <= clause.value;
        case "hpFractionBelow":    return subject.stats.currentHealth / subject.stats.maxHealth < clause.value;
        case "roundIs":            return state.round === clause.value;
        case "roundAtMost":        return state.round <= clause.value;
        default:                   return false;
    }
}

//--- legality ---

function riderOptionFor(actor, weapon, optionId) {
    const rider = getStrikeRider(actor.classOption);
    if (!rider) return null;
    if (!weaponMatchesFilter(rider, weapon)) return null;
    const option = rider.options.find(o => o.id === optionId);
    if (!option) return null;
    const gate = option.requiresCondition ?? rider.requiresCondition;
    //The frontend reads requiresCondition off the option; the served backend copy has it on the rider
    if (gate && option.id !== "normal" && !hasCondition(actor, gate)) return { option, blocked: "riderUnavailable" };
    if (option.oncePerTurnTrait && (actor.spentRiders ?? []).includes(traitSpendKey(option.oncePerTurnTrait))) {
        return { option, blocked: "traitSpent" };
    }
    return { option, blocked: null };
}

function legalityOf(state, actor, line) {
    const targets = resolveTargets(line, state, actor);
    if (targets.length === 0) return { ok: false, code: "noLegalTarget" };

    if (line.action.type === "weapon") {
        const weapon = WEAPONS[line.action.name];
        if (!weapon) return { ok: false, code: "noSuchAction" };
        let cost = 1;
        let rider = null;
        if (line.answers.strikeRider) {
            rider = riderOptionFor(actor, weapon, line.answers.strikeRider.optionId);
            if (!rider) return { ok: false, code: "riderUnavailable" };
            if (rider.blocked) return { ok: false, code: rider.blocked };
            cost = rider.option.actionCost ?? 1;
        }
        if (actionsLeft(actor) < cost) return { ok: false, code: "notEnoughActions" };
        return { ok: true, cost, targets, weapon, riderOption: rider?.option ?? null };
    }

    const module = actionModules[line.action.name] ?? featureActions[line.action.name];
    if (!module) return { ok: false, code: "noSuchAction" };
    if (featureActions[line.action.name] && !actorHasFeatureAction(actor.classOption, line.action.name)) {
        return { ok: false, code: "noAction" };
    }
    const cost = typeof module.actionCost === "number" ? module.actionCost : 1;
    if (actionsLeft(actor) < cost) return { ok: false, code: "notEnoughActions" };
    return { ok: true, cost, targets, module };
}

//--- the priority list read ---

function select(plan, state, actor, record) {
    for (const line of plan.lines) {
        /*
            The third reason a line does not fire, and planMode's line table has only two columns.
            A `once` line reads as never passed over at all unless its spends are counted, which
            makes a plan look like it was never offered the action it deliberately held back.
        */
        const bucket = (record.passedOver[line.id] ??= { illegal: 0, guardFailed: 0, spent: 0 });
        if (line.once === "perTurn" && actor._firedThisTurn.has(line.id)) { bucket.spent += 1; continue; }
        if (line.once === "perEncounter" && actor._firedThisEncounter.has(line.id)) { bucket.spent += 1; continue; }

        const legality = legalityOf(state, actor, line);
        if (!legality.ok) { bucket.illegal += 1; continue; }
        if (!(line.when ?? []).every(c => clauseHolds(c, state, actor, legality.targets))) {
            bucket.guardFailed += 1;
            continue;
        }
        return { line, legality };
    }
    return null;
}

//--- taking one action ---

function buildAction(line, actor, targets, legality) {
    if (line.action.type === "weapon") {
        let data = legality.weapon;
        if (line.answers.strikeRider) data = injectStrikeRider(data, actor, line.answers.strikeRider);
        data = injectStrikeAugments(data, actor, targets);
        data = injectGrants(data, data.name, actor);
        return { actionData: data, actionType: "weapon" };
    }
    const raw = legality.module;
    const hydrated = featureActions[line.action.name] ? hydrateFeatureAction(raw, actor.classOption) : raw;
    return { actionData: injectGrants(hydrated, line.action.name, actor), actionType: "global_action" };
}

function takeAction(state, actor, line, legality, record) {
    const targets = legality.targets;
    const built = buildAction(line, actor, targets, legality);

    /*
        The resolver writes the applied bonuses into the stats it is handed, so it is given clones and
        the results have their stats put back afterwards. This is the same restore battleController
        does; without it a flanking penalty would settle onto the creature permanently.
    */
    const actorStatsBefore = structuredClone(actor.stats);
    const targetStatsBefore = targets.map(t => structuredClone(t.stats));
    const hpBefore = targets.map(t => t.stats.currentHealth);
    const slugsBefore = targets.map(t => new Set((t.effects ?? []).map(e => e.slug)));

    //Flanking is drawn once per turn (planMode section 4) and priced as off-guard's AC penalty
    const defensiveBonuses = {};
    if (actor._hasFlank) {
        targets.forEach(t => { defensiveBonuses[t.sourceID] = { ac: { circumstance: -FLANK_AC_PENALTY } }; });
    }

    /*
        No Math.random swap any more: phase 1 threaded the streams into the resolver, so the probe
        hands them over the way the real engine will. That the run still reproduces is the check that
        the threading missed nothing.
    */
    const result = resolveActionHelper(
        structuredClone(actor),
        targets.map(t => structuredClone(t)),
        built,
        "luck",
        {},
        defensiveBonuses,
        {
            lite: true,
            round: state.round,
            actionName: line.action.name,
            rng: state.rng,
            newId: idFactory(runPrefix({
                runIndex: state.runIndex, round: state.round, actorId: actor.id, actionIndex: state.actionIndex,
            })),
        },
    );
    state.resolves += 1;

    const updatedActor = result.updatedActiveActor;
    updatedActor.stats = {
        ...actorStatsBefore,
        currentHealth: updatedActor.stats.currentHealth,
        tempHP: updatedActor.stats.tempHP ?? actorStatsBefore.tempHP,
    };
    delete updatedActor._breakdown;

    result.updatedTargetCharacters.forEach((updated, i) => {
        updated.stats = {
            ...targetStatsBefore[i],
            currentHealth: updated.stats.currentHealth,
            tempHP: updated.stats.tempHP ?? targetStatsBefore[i].tempHP,
        };
        delete updated._breakdown;
        const dealt = Math.max(0, hpBefore[i] - updated.stats.currentHealth);
        if (dealt > 0) {
            record.damageByActor[actor.id] = (record.damageByActor[actor.id] ?? 0) + dealt;
            record.damageTakenByActor[updated.id] = (record.damageTakenByActor[updated.id] ?? 0) + dealt;
            if (updated.stats.currentHealth <= 0) record.kills[actor.id] = (record.kills[actor.id] ?? 0) + 1;
        }
        (updated.effects ?? []).forEach(e => {
            if (slugsBefore[i].has(e.slug)) return;
            record.conditionLandings.push({ slug: e.slug, appliedBy: actor.id, action: line.action.name, round: state.round });
        });
    });

    //A finisher spends the panache the frontend spends on commit, which no resolver call does
    const consumed = legality.riderOption?.consumesCondition;
    if (consumed) updatedActor.effects = (updatedActor.effects ?? []).filter(e => e.slug !== consumed);
    if (legality.riderOption?.oncePerTurnTrait) {
        const key = traitSpendKey(legality.riderOption.oncePerTurnTrait);
        updatedActor.spentRiders = [...new Set([...(updatedActor.spentRiders ?? []), key])];
    }

    //Actions are spent last, the way the live path spends them once the resolve has come back
    const remaining = [...actor.actionsRemaining];
    for (let i = 0; i < legality.cost; i++) {
        const idx = remaining.lastIndexOf(true);
        if (idx !== -1) remaining[idx] = false;
    }
    updatedActor.actionsRemaining = remaining;
    updatedActor._firedThisTurn = actor._firedThisTurn;
    updatedActor._firedThisEncounter = actor._firedThisEncounter;
    updatedActor._hasFlank = actor._hasFlank;

    writeBack(state, updatedActor);
    result.updatedTargetCharacters.forEach(t => writeBack(state, t));
}

//Puts a resolved combatant back into the state, keeping the loop's own per-turn bookkeeping
function writeBack(state, updated) {
    state.combatants = state.combatants.map(c => {
        if (c.id !== updated.id) return c;
        return {
            ...c, ...updated,
            actionsRemaining: updated.actionsRemaining ?? c.actionsRemaining,
            _firedThisTurn: c._firedThisTurn,
            _firedThisEncounter: c._firedThisEncounter,
            _hasFlank: c._hasFlank,
        };
    });
}

//--- the turn and round boundaries ---

function startTurn(state, actor) {
    const chance = state.assumptions.flanking?.[actor.id] ?? 0;
    const flank = chance > 0 && state.rng.for(slotOf(actor), PURPOSES.ASSUMPTION).next() < chance;
    state.combatants = state.combatants.map(c => c.id === actor.id
        ? { ...c, _hasFlank: flank, _firedThisTurn: new Set() }
        : c);
}

/*
    Everything PF2e times to the end of a creature's own turn. Only the decrement clock is modelled,
    which is frightened and clumsy: persistent damage and its recovery check are left out on purpose,
    because nothing in the probe's plans applies any.
*/
function endTurn(state, actorId) {
    state.combatants = state.combatants.map(c => {
        if (c.id !== actorId) return c;
        const effects = (c.effects ?? [])
            .map(e => e.duration?.type === "decrement" ? { ...e, value: e.value - 1 } : e)
            .filter(e => e.duration?.type !== "decrement" || e.value > 0)
            .filter(e => e.duration?.type !== "currentTurn");
        //MAP and the once-per-turn ledger belong to a turn, and every creature acts once a round here
        return { ...c, effects, mapAttacks: 0, spentRiders: [] };
    });
}

function endRound(state) {
    state.combatants = state.combatants.map(c => ({
        ...c,
        actionsRemaining: Array(BASE_ACTIONS).fill(true),
        effects: (c.effects ?? [])
            .map(e => e.duration?.type === "rounds"
                ? { ...e, duration: { ...e.duration, remaining: (e.duration.remaining ?? 1) - 1 } }
                : e)
            .filter(e => e.duration?.type !== "rounds" || (e.duration.remaining ?? 0) > 0)
            .filter(e => e.duration?.type !== "endOfRound"),
    }));
    state.round += 1;
    state.rng = roundStreams(state.seed, state.runIndex, state.round);
}

const sideIsOut = (state, side) => state.combatants.filter(c => c.side === side).every(isOut);
const isOver = (state) => sideIsOut(state, "hero") || sideIsOut(state, "foe");

//--- one run ---

export function runOnce({ combatants, plans, assumptions, seed, runIndex, roundCap }) {
    const state = {
        round: 1,
        actionIndex: 0,
        resolves: 0,
        assumptions,
        seed,
        runIndex,
        //Rebuilt every round, so a divergence cannot reach across a round boundary
        rng: roundStreams(seed, runIndex, 1),
        combatants: combatants.map(c => ({
            ...c,
            actionsRemaining: Array(BASE_ACTIONS).fill(true),
            _firedThisTurn: new Set(),
            _firedThisEncounter: new Set(),
            _hasFlank: false,
        })),
    };

    const record = {
        runIndex,
        outcome: "unfinished",
        rounds: 0,
        damageByActor: {},
        damageTakenByActor: {},
        kills: {},
        lineFirings: {},
        passedOver: {},
        conditionLandings: [],
    };

    //Fixed initiative: heroes first, in the order they were handed over
    const order = state.combatants.map(c => c.id);

    while (state.round <= roundCap && !isOver(state)) {
        for (const actorId of order) {
            let actor = state.combatants.find(c => c.id === actorId);
            if (!actor || isOut(actor)) continue;
            startTurn(state, actor);

            let spent = 0;
            while (spent < MAX_ACTIONS_PER_TURN) {
                actor = state.combatants.find(c => c.id === actorId);
                if (isOut(actor) || isOver(state) || actionsLeft(actor) === 0) break;

                const picked = select(plans[actorId], state, actor, record);
                if (!picked) break;

                record.lineFirings[picked.line.id] = (record.lineFirings[picked.line.id] ?? 0) + 1;
                actor._firedThisTurn.add(picked.line.id);
                actor._firedThisEncounter.add(picked.line.id);

                state.actionIndex = spent;
                takeAction(state, actor, picked.line, picked.legality, record);
                spent += 1;

                if (picked.line.endsTurn) break;
            }
            endTurn(state, actorId);
            if (isOver(state)) break;
        }
        record.rounds = state.round;
        if (isOver(state)) break;
        endRound(state);
    }

    record.resolves = state.resolves;
    if (sideIsOut(state, "foe")) record.outcome = "heroesWin";
    else if (sideIsOut(state, "hero")) record.outcome = "foesWin";
    else { record.outcome = "unfinished"; record.rounds = roundCap; }

    record.heroDamageTaken = state.combatants
        .filter(c => c.side === "hero")
        .reduce((sum, c) => sum + (record.damageTakenByActor[c.id] ?? 0), 0);
    record.foeDamageTaken = state.combatants
        .filter(c => c.side === "foe")
        .reduce((sum, c) => sum + (record.damageTakenByActor[c.id] ?? 0), 0);

    return record;
}

//--- N runs ---

export function runMany({ makeCombatants, plans, assumptions, seed, runs, roundCap = 10 }) {
    const records = [];
    for (let i = 0; i < runs; i++) {
        records.push(runOnce({ combatants: makeCombatants(), plans, assumptions, seed, runIndex: i, roundCap }));
    }
    return records;
}
