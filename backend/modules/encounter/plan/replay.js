/*
    Replay: the plan, run once against the fight it was drafted from, with the dice pinned.

    This is the strongest test that a recording is complete, and it is a test rather than a feature.
    The drafter turns a played fight into a list of lines and reasons (see recorder.js), and everything
    it decides is a claim: this action fired because the target was not yet frightened, that one
    because panache was in hand. A claim like that is unfalsifiable from the recording it came out of.
    Replay falsifies it. Run the list against the same fight with the same dice, and anything the draft
    forgot shows up as a step where the plan did something the player did not.

    Two things it is deliberately not.

    It is not an authoring model. A recording is a sequence and a plan is a priority list, and the
    whole reason for the list is that step seven stops being the Finisher the moment a run arrives at
    step seven in a different state. A plan that replays perfectly is a plan that describes one fight
    faithfully, which is necessary and nowhere near sufficient; the thousand runs are what say whether
    it describes any others.

    It is not a rerun of the recorded fight. What is pinned is the degree each roll came to, which is as
    much of a played fight as anything writes down: nobody records the d20 behind the success. A pinned
    step resolves in choose mode, which does not roll damage at all but takes it at the average, so the
    replayed fight drifts from the recorded one in hit points and stops when its own run out. Nothing
    here compares hit points. What is compared is the decisions, because the decisions are the plan.
*/

import { runOnce } from "../run.js";
import { combatantsFor } from "../combatant.js";
import { slotOf } from "../rng.js";
import { draftPlan } from "./recorder.js";
import { planProblems } from "./select.js";

//The recorder's own cap, held again here: a client is not the thing that decides how long a fight was
export const MAX_TAKES = 400;

/*
    Which slot each recorded creature stood in.

    A played fight names its creatures off the clock and a scenario names them by slot, so the join is
    the character they were both built from. It is ambiguous exactly when two slots hold the same
    sheet, which is a fight against two identical ogres, and that is refused rather than guessed: a
    replay that attributed the wrong ogre's Strike would report a divergence in the plan for a reason
    that is entirely the replay's own.
*/
function slotsBySource(scenario) {
    const bySource = new Map();
    for (const slot of [...(scenario.heroes ?? []), ...(scenario.foes ?? [])]) {
        if (!slot.characterId) continue;
        bySource.set(slot.characterId, [...(bySource.get(slot.characterId) ?? []), slot.id]);
    }
    return bySource;
}

const slotFor = (bySource, sourceID) => {
    const slots = bySource.get(sourceID) ?? [];
    return slots.length === 1 ? slots[0] : null;
};

/*
    The recorded takes, in the vocabulary the replay compares against: addressed by slot, numbered by
    round rather than by whatever the fight called its rounds, and carrying the degree each target's
    roll came to.

    Rounds are renumbered because a recording does not have to start at round 1. A battle loaded and
    carried on from round 3 records rounds 3, 4, 5, and a pin schedule keyed by those would pin nothing
    at all. Renumbering makes the schedule line up; it does not make the fight the same fight, which is
    what the caveat about it says.
*/
function recordedSteps(takes, bySource) {
    const rounds = [...new Set(takes.map(t => t.round ?? 1))].sort((a, b) => a - b);
    const roundIndex = new Map(rounds.map((round, i) => [round, i + 1]));

    return takes.map((take, index) => {
        //Keyed by slot rather than by the id the fight gave the creature, which nothing outside it knows
        const outcomes = {};
        (take.targetIds ?? []).forEach((id, i) => {
            const slot = slotFor(bySource, (take.targetSourceIDs ?? [])[i]);
            const degree = take.outcomes?.[id];
            if (slot && degree) outcomes[slot] = degree;
        });

        /*
            Three states, not two. A take recorded before the degrees were kept has none; an automatic
            action rolled nothing and correctly has none; and both look identical from here unless the
            recorder writes the empty case down. So an absent field is a gap in the recording and an
            empty one is an action with nothing to pin, and only the first is worth a caveat.
        */
        const degreesKnown = take.outcomes !== undefined
            && (Object.keys(take.outcomes).length === 0 || Object.keys(outcomes).length > 0);

        const targetSlotIds = (take.targetSourceIDs ?? []).map(source => slotFor(bySource, source)).filter(Boolean);

        return {
            index,
            round: roundIndex.get(take.round ?? 1) ?? 1,
            recordedRound: take.round ?? 1,
            slotId: slotFor(bySource, take.actorSourceID),
            action: { name: take.actionName, type: take.actionType },
            answers: take.answers ?? {},
            targetSlotIds,
            /*
                Targets are compared only where the recording says who they were. An action that named
                nobody is a self-targeting one, and the replay resolves that to the actor: comparing
                the two would report every Rage in the fight as a divergence.
            */
            namedTargets: (take.targetIds ?? []).length > 0,
            targetsKnown: (take.targetIds ?? []).length > 0
                && targetSlotIds.length === (take.targetIds ?? []).length,
            outcomes,
            degreesKnown,
        };
    });
}

/*
    What each turn came to, in the order it came to it. The nth action of a creature's round in the
    recording pins the nth action of the same creature's round in the replay, which holds for exactly
    as long as the two fights agree, and the moment they stop agreeing the diff has already said so.
*/
function pinSchedule(steps) {
    const byTurn = new Map();
    for (const step of steps) {
        const key = `${step.slotId}|${step.round}`;
        byTurn.set(key, [...(byTurn.get(key) ?? []), step.outcomes]);
    }

    return ({ slotId, round, actionIndex, targets }) => {
        const recorded = byTurn.get(`${slotId}|${round}`)?.[actionIndex];
        if (!recorded) return null;

        /*
            All of a line's targets or none of them. A pin resolves in choose mode, which applies only
            what it is handed, so a target the recording cannot name a degree for would come out of the
            replay untouched: an attack that hit in the fight and did nothing at all in the replay,
            reported as though the plan had chosen it.
        */
        const pin = {};
        for (const target of targets) {
            const degree = recorded[slotOf(target)];
            if (!degree) return null;
            pin[target.id] = degree;
        }
        return Object.keys(pin).length ? pin : null;
    };
}

//The order the creatures acted in, which the replay holds rather than rolls: initiative is not the plan
const initiativeFromSteps = (steps) => [...new Set(steps.map(s => s.slotId).filter(Boolean))];

//The answer keys the two disagree about, by value: an answer absent and an answer null are one thing
const answerDifferences = (a, b) => {
    const keys = [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])];
    return keys.filter(key => JSON.stringify(a?.[key] ?? null) !== JSON.stringify(b?.[key] ?? null));
};

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

const nameOf = (step) => `${step.action?.name}`;

/*
    Why one step of the replay is not the step the fight took, in the terms the author would use.

    One reason, the first found, and in the order that reads: who acted, what they did, what they
    answered, who they did it to. Four reasons stacked on one step is a wall of text about a single
    divergence, and the second and later ones are usually consequences of the first.
*/
function divergence(was, now) {
    if (!was) return { kind: "extra", why: `the plan took ${nameOf(now)} here and the fight was already over` };
    if (!now) return { kind: "missing", why: `the fight took ${nameOf(was)} here and the plan had nothing left to do` };

    if (was.slotId !== now.slotId) {
        return { kind: "actor", why: `${was.slotId} acted here in the fight and ${now.slotId} acts in the replay` };
    }
    if (was.action?.name !== now.action?.name || was.action?.type !== now.action?.type) {
        return { kind: "action", why: `the fight took ${nameOf(was)} and the plan takes ${nameOf(now)}` };
    }

    /*
        The check the action name cannot make. A Finisher and a plain Strike are the same weapon
        answered differently, so a draft that lost the rider replays as an ordinary Strike with the
        right name on it, which is the exact substitution the whole mode exists to keep out.
    */
    const differing = answerDifferences(was.answers, now.answers);
    if (differing.length) {
        return {
            kind: "answers",
            why: differing
                .map(key => `${key} was ${JSON.stringify(was.answers?.[key] ?? null)} and is now ${JSON.stringify(now.answers?.[key] ?? null)}`)
                .join("; "),
        };
    }

    if (was.targetsKnown && !sameList(was.targetSlotIds, now.targetSlotIds)) {
        return {
            kind: "targets",
            why: `the same action on a different target: ${was.targetSlotIds.join(", ")} in the fight, ${now.targetSlotIds.join(", ") || "nobody"} in the replay`,
        };
    }

    return null;
}

/*
    Everything that stops a replay before it starts. A list rather than the first one, for the same
    reason planProblems is: an author fixing one thing at a time is an author making four round trips.
*/
export function replayProblems({ scenario, takes }) {
    const problems = [];
    if (!Array.isArray(takes) || takes.length === 0) {
        problems.push("nothing was recorded, so there is no fight to replay against");
        return problems;
    }
    if (takes.length > MAX_TAKES) problems.push(`at most ${MAX_TAKES} recorded actions in one replay`);

    const bySource = slotsBySource(scenario);
    const named = new Set();
    for (const take of takes) {
        const sources = [take.actorSourceID, ...(take.targetSourceIDs ?? [])].filter(Boolean);
        for (const source of sources) {
            if (named.has(source)) continue;
            named.add(source);
            const slots = bySource.get(source) ?? [];
            if (slots.length === 0) problems.push(`someone in the recording is not in the scenario: ${source}`);
            if (slots.length > 1) {
                problems.push(`two slots hold the same character (${slots.join(", ")}), so a replay cannot tell which of them acted`);
            }
        }
    }
    return problems;
}

/*
    The plans the replay runs. A slot that already carries one is authored and is the thing under test;
    an empty slot is drafted from what that creature did, which is the case this exists for, and the
    result says which is which. A drafted plan replaying perfectly says the drafter read the fight
    correctly; an authored one replaying perfectly says the author did.
*/
function plansFor({ scenario, steps, takes, catalogsBySlot, charactersById }) {
    const plansBySlot = {};
    const drafted = [];
    const notes = [];
    const problems = [];

    for (const slot of [...(scenario.heroes ?? []), ...(scenario.foes ?? [])]) {
        const catalog = catalogsBySlot?.[slot.id] ?? null;

        if ((slot.plan?.lines ?? []).length) {
            plansBySlot[slot.id] = slot.plan;
        } else {
            const mine = takes.filter((_, i) => steps[i].slotId === slot.id);
            //A creature that never acted has nothing to draft from, and an empty plan is the truth about it
            if (mine.length === 0) { plansBySlot[slot.id] = { lines: [] }; continue; }

            const classOption = charactersById?.[slot.characterId]?.classOption ?? null;
            const draft = draftPlan(mine, { catalog, classOption });
            plansBySlot[slot.id] = draft.plan;
            drafted.push(slot.id);
            notes.push(...draft.notes.map(note => ({ ...note, slotId: slot.id })));
        }

        /*
            Whatever it ends up running, on the same terms a stored plan is held to, minus the advisory
            about a guarded last line: that one is authoring advice and this is a diagnostic. The check
            that matters here is the numeric walk over the bonuses, because a bonus that is not a number
            reaches the resolver as one and comes back NaN, and the recording is where they come from.
        */
        for (const problem of planProblems(plansBySlot[slot.id], { catalog, advisories: false })) {
            problems.push(`${slot.id}: ${problem}`);
        }
    }

    return { plansBySlot, drafted, notes, problems };
}

/*
    What makes a divergence untrustworthy rather than informative.

    A diff is only evidence about the plan once everything else about the two fights is the same, and
    some of what is not the same cannot be fixed from here. These are said out loud rather than left
    for someone to work out from a step that looks wrong for no reason.
*/
function caveatsOf({ scenario, steps, drafted, replayed }) {
    /*
        First, and always, because every other caveat here is conditional and this one is structural. A
        recording keeps the degree a roll came to and never the die behind it, so a pinned step is
        applied at its degree with average damage: the replayed fight is a fight with the same
        decisions in it and different hit points, and it ends when its own hit points run out.
    */
    const caveats = [
        "damage is not pinned, only the degree each roll came to, so the replayed fight drifts from the recorded one in hit points and can end a step early or late",
    ];

    for (const [key, perSlot] of Object.entries(scenario.assumptions ?? {})) {
        for (const [slotId, value] of Object.entries(perSlot ?? {})) {
            if (typeof value === "number" && value > 0 && value < 1) {
                caveats.push(`${slotId}: ${key} is drawn at ${value} rather than declared either way, so it is a second reason two fights differ`);
            }
        }
    }

    const unnamed = steps.filter(s => s.namedTargets && !s.targetsKnown).length;
    if (unnamed > 0) {
        caveats.push(`${unnamed} of ${steps.length} recorded actions do not say which creature they were aimed at, so the replay does not compare their targets`);
    }

    const unrecorded = steps.filter(s => !s.degreesKnown).length;
    if (unrecorded) {
        caveats.push(`${unrecorded} of ${steps.length} recorded actions did not keep the degree they rolled, so the replay rolled them again`);
    }
    const rolled = replayed.filter(s => !s.pinnedTo).length;
    if (rolled && rolled !== unrecorded) {
        caveats.push(`${rolled} of ${replayed.length} replayed actions ran on fresh dice, because nothing in the recording lines up with them`);
    }

    if (steps[0] && steps[0].recordedRound !== 1) {
        caveats.push(`the recording starts in round ${steps[0].recordedRound}, so the replay reproduces its actions from a fight that has not had its first rounds`);
    }
    if (steps.length === MAX_TAKES) {
        caveats.push(`the recorder keeps ${MAX_TAKES} actions, and this is exactly ${MAX_TAKES}: the fight may have been longer than what is here`);
    }
    if (drafted.length) {
        caveats.push(`${drafted.join(", ")}: the plan replayed was drafted from this fight rather than written, so the diff is a test of the drafter`);
    }

    return caveats;
}

/*
    The replay, and what it came to.

    `matched` counts steps rather than fights, and `divergedAt` is the finding: everything after the
    first divergence is two fights that have already parted, so a diff with one real problem in it can
    report twenty steps wrong and mean one.
*/
export function replayDiff({ scenario, charactersById, catalogsBySlot, takes = [] }) {
    const problems = replayProblems({ scenario, takes });
    if (problems.length) return { ran: false, problems };

    const { combatants, missing } = combatantsFor({ scenario, charactersById });
    if (missing.length) {
        return { ran: false, problems: missing.map(id => `${id}: the character in this slot is not one of yours`) };
    }

    const bySource = slotsBySource(scenario);
    const steps = recordedSteps(takes, bySource);
    const plans = plansFor({ scenario, steps, takes, catalogsBySlot, charactersById });
    if (plans.problems.length) return { ran: false, problems: plans.problems };

    /*
        Two premises the replay holds still rather than rolling. Initiative is the recording's, because
        an order rolled fresh reorders every step and reports the whole fight as a divergence for a
        reason that has nothing to do with the plan. And the cap is raised to fit the recording, so a
        fight longer than the scenario's cap is compared rather than cut off at it.
    */
    const forReplay = {
        ...scenario,
        initiative: { mode: "fixed", order: initiativeFromSteps(steps) },
        roundCap: Math.max(scenario.roundCap ?? 10, steps[steps.length - 1]?.round ?? 1),
    };

    const record = runOnce({
        scenario: forReplay,
        combatants,
        plansBySlot: plans.plansBySlot,
        catalogsBySlot,
        runIndex: 0,
        trace: true,
        pinFor: pinSchedule(steps),
    });

    const replayed = record.trace ?? [];
    const diff = [];
    let divergedAt = null;
    for (let i = 0; i < Math.max(steps.length, replayed.length); i++) {
        const was = steps[i] ?? null;
        const now = replayed[i] ?? null;
        const difference = divergence(was, now);
        if (difference && divergedAt === null) divergedAt = i;
        diff.push({
            index: i,
            recorded: was && {
                round: was.recordedRound, slotId: was.slotId, action: was.action,
                answers: was.answers, targetSlotIds: was.targetSlotIds, outcomes: was.outcomes,
            },
            replayed: now && {
                round: now.round, slotId: now.slotId, lineId: now.lineId, action: now.action,
                answers: now.answers, targetSlotIds: now.targetSlotIds, outcomes: now.outcomes,
                pinnedTo: now.pinnedTo,
            },
            matched: !difference,
            kind: difference?.kind ?? null,
            why: difference?.why ?? null,
        });
    }

    /*
        Two verdicts, because a step count is worth less than a decision.

        Damage is not pinned and cannot be: a played fight records the degree a roll came to and nobody
        writes down the die that produced it, so a pinned step is applied at its degree with average
        damage. The replayed fight therefore drifts from the recorded one in hit points and ends a step
        or two early or late, and that tail is not a finding about the plan. So the strict verdict is
        kept, and beside it the one that means something: of the steps the two fights both have, did
        the plan decide what the player decided.
    */
    const shared = Math.min(steps.length, replayed.length);
    const decision = diff.slice(0, shared).find(step => !step.matched) ?? null;

    return {
        ran: true,
        //The plan did what the fight did, every step of it, and stopped where the fight stopped
        complete: divergedAt === null && steps.length === replayed.length,
        //Every step the two fights share is the same decision, which is the claim worth acting on
        decisionsMatched: decision === null,
        decisionDivergedAt: decision?.index ?? null,
        of: steps.length,
        took: replayed.length,
        matched: diff.filter(s => s.matched).length,
        divergedAt,
        steps: diff,
        drafted: plans.drafted,
        notes: plans.notes,
        caveats: caveatsOf({ scenario, steps, drafted: plans.drafted, replayed }),
        //What the replayed fight came to, which is not compared: pinned degrees are not pinned damage
        run: { rounds: record.rounds, outcome: record.outcome },
        problems: [],
    };
}
