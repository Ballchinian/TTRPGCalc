/*
    The priority list, read top to bottom every time the actor has an action to spend. The first line
    whose action is legal and whose guard holds is the one that fires. Nothing else is consulted,
    nothing nests, and there is no cursor to keep.

    This is the whole of the authoring language, and it is four lines of control flow. What it replaces
    is a recorded sequence addressed by position, which cannot survive a thousand divergent runs: step
    seven is the Finisher only while every run arrives at step seven in the same state, and that is the
    one thing a thousand runs exist to disprove.

    Three things the list gets for free that the sequence needed machinery for. The fallback is the next
    line down. The guard is the condition on the line. The alternate is two lines rather than a nesting.
*/

import { legalityOf } from "../legality.js";
import { slotOf } from "../rng.js";
import { unansweredFor } from "../questions.js";
import { guardHolds, clauseProblem } from "./clauses.js";
import { resolveTargets, targetingProblem } from "./targeting.js";

//Why a line did not fire, which is also what the line table counts
export const PASSED_OVER = Object.freeze({
    SPENT: "spent",             //`once` already used, this turn or this encounter
    ILLEGAL: "illegal",         //the action could not be taken
    GUARD_FAILED: "guardFailed", //the condition on the line did not hold
    UNANSWERED: "unanswered",   //an applicable question has no answer on the line
});

/*
    A line is addressed by the slot reading it as well as by its own id. Ids are unique inside one plan
    and nowhere else, and the recorder names them after the action, so two slots both carrying a rapier
    both call it "rapier" and a single-keyed table would report one row that is the sum of two creatures.
*/
export const lineKey = (slotId, lineId) => `${slotId}:${lineId}`;

/*
    Counts one reason a line did not fire. Written only on a refusal, so the sink means what its name
    says: a line that fires leaves no row here, and the readout gets its full list of lines from the
    plan rather than from this.
*/
const bump = (record, key, reason) => {
    if (!record) return;
    const bucket = (record[key] ??= { spent: 0, illegal: 0, guardFailed: 0, unanswered: 0 });
    bucket[reason] += 1;
};

const isSpent = (line, actor) =>
    (line.once === "perTurn" && actor._firedThisTurn?.has(line.id))
    || (line.once === "perEncounter" && actor._firedThisEncounter?.has(line.id));

/*
    Every bonus on a line that is not a number, by the path it sits at. Walked rather than shape
    checked, because the map nests three deep and differently on each side: offensive is
    weapon.attack.status, defensive is keyed by the target's sourceID first.
*/
const nonNumericBonuses = (bonuses, path = "bonuses") => {
    if (bonuses === undefined || bonuses === null) return [];
    if (typeof bonuses !== "object" || Array.isArray(bonuses)) return [path];
    return Object.entries(bonuses).flatMap(([key, value]) => (
        typeof value === "number"
            ? (Number.isFinite(value) ? [] : [`${path}.${key}`])
            : nonNumericBonuses(value, `${path}.${key}`)
    ));
};

/*
    Reads the list once. `passedOver` is a sink the caller owns, so the run record accumulates across a
    whole fight rather than being rebuilt per action.

    The `spent` bucket is a phase 0 finding. planMode's line table has only illegal and guard failed,
    and a `once` line reads as never passed over at all without a third column, which makes a plan look
    like it was never offered the action it deliberately held back.
*/
export function selectLine({ plan, state, actor, catalog, passedOver = null }) {
    const slotId = slotOf(actor);
    for (const line of plan?.lines ?? []) {
        const key = lineKey(slotId, line.id);
        if (isSpent(line, actor)) { bump(passedOver, key, PASSED_OVER.SPENT); continue; }

        const targets = resolveTargets(line.targeting, { state, actor });
        const module = catalog.lookup(line.action.name, line.action.type, actor.classOption);
        const verdict = legalityOf({
            actor,
            action: line.action,
            answers: line.answers ?? {},
            weapon: line.action.type === "weapon" ? module : null,
            module: line.action.type === "weapon" ? null : module,
            targets,
        });
        if (!verdict.ok) { bump(passedOver, key, PASSED_OVER.ILLEGAL); continue; }

        /*
            A line missing an answer is refused rather than defaulted, and named. Defaulting is exactly
            how a plan comes to mean something the author did not write, and a wrong distribution looks
            precisely like a right one.
        */
        const missing = module ? unansweredFor(module, actor, line.answers ?? {}) : [];
        if (missing.length > 0) { bump(passedOver, key, PASSED_OVER.UNANSWERED); continue; }

        if (!guardHolds(line.when, { state, actor, targets })) {
            bump(passedOver, key, PASSED_OVER.GUARD_FAILED);
            continue;
        }

        return { line, key, legality: verdict, targets, module };
    }
    return null;
}

/*
    What is wrong with a plan, for the editor to refuse before it is stored and for a run to refuse
    before it spends a thousand fights on it. Returns a list rather than throwing on the first, because
    an author fixing one problem at a time is an author fixing four problems in four round trips.
*/
export function planProblems(plan, { catalog = null, actor = null, advisories = true } = {}) {
    const problems = [];
    const lines = plan?.lines;
    if (!Array.isArray(lines)) return ["a plan is a list of lines"];
    if (lines.length === 0) problems.push("a plan with no lines does nothing at all");

    const seen = new Set();
    for (const line of lines) {
        const where = line?.id ?? "(a line with no id)";
        if (!line?.id) problems.push("every line needs an id, so the readout can name it");
        else if (seen.has(line.id)) problems.push(`two lines share the id "${line.id}"`);
        seen.add(line?.id);

        if (!line?.action?.name || !line?.action?.type) {
            problems.push(`${where}: a line has to name an action and its type`);
        } else if (catalog && !catalog.lookup(line.action.name, line.action.type, actor?.classOption)) {
            problems.push(`${where}: nothing in the catalog is called "${line.action.name}"`);
        }

        const targeting = targetingProblem(line?.targeting);
        if (targeting) problems.push(`${where}: ${targeting}`);

        for (const clause of line?.when ?? []) {
            const problem = clauseProblem(clause);
            if (problem) problems.push(`${where}: ${problem}`);
        }

        if (line?.once && !["perTurn", "perEncounter"].includes(line.once)) {
            problems.push(`${where}: "${line.once}" is not a way of spending a line once`);
        }
        if (line?.onIllegal && !["skip", "endTurn"].includes(line.onIllegal)) {
            problems.push(`${where}: onIllegal is "skip" or "endTurn"`);
        }
        if (line?.pin && !["criticalSuccess", "success", "failure", "criticalFailure"].includes(line.pin)) {
            problems.push(`${where}: "${line.pin}" is not a degree of success`);
        }

        /*
            A bonus that is not a number reaches the resolver as one and leaves it as NaN, which reads
            as an attack that always misses rather than as an error, in every one of a thousand runs.
        */
        for (const at of nonNumericBonuses(line?.bonuses)) {
            problems.push(`${where}: ${at} is not a number`);
        }
    }

    /*
        A list whose last line carries a guard can run out of things to do with an action in hand. That
        is legal and sometimes meant, but it is almost always an author forgetting the plain Strike at
        the bottom, so it is said out loud rather than left to show up as a turn that did nothing.

        It is the one thing here that is not an error, which is why a caller can turn it off. A replay
        has to decide whether to run rather than whether to store, and refusing to replay a plan for
        being untidy would refuse most of what the drafter produces.
    */    const last = lines[lines.length - 1];
    if (advisories && last && (last.when ?? []).length > 0) {
        problems.push("the last line has a condition on it, so some turns will end with actions unspent");
    }

    return problems;
}

//The line shape with everything optional filled in, so an editor can post a partial one
export const normaliseLine = (line) => ({
    id: line.id,
    action: line.action,
    targeting: line.targeting ?? "lowestHP",
    answers: line.answers ?? {},
    /*
        Kept nowhere else: the bonuses live in localStorage.battleSession, which is not saved with a
        battle and is not in the recap, so a line that drops them resolves as a different action with
        nothing on the readout to say so.
    */
    bonuses: {
        offensive: line.bonuses?.offensive ?? {},
        defensive: line.bonuses?.defensive ?? {},
    },
    when: line.when ?? [],
    once: line.once ?? null,
    pin: line.pin ?? null,
    onIllegal: line.onIllegal ?? "skip",
});
