/*
    The `when` on a line: every clause is a comparison against state the engine already holds.

    Small on purpose. All the clauses on a line are ANDed and there is no OR, because if you want OR
    you write two lines, and that is the priority list discipline rather than a limitation of it. A
    plan nobody can read back produces a summary whose premises nobody can state, and the readout is
    the point of the whole mode.

    "Precise Strike Finisher if panache is up, plain Strike otherwise" is two lines, the first carrying
    one clause. Nothing nests.
*/

import { isOut } from "../outcome.js";

const conditionValue = (c, slug) => (c?.effects ?? []).find(e => e.slug === slug)?.value ?? 0;
const hasCondition = (c, slug) => (c?.effects ?? []).some(e => e.slug === slug);
const actionsLeft = (c) => (c?.actionsRemaining ?? []).filter(Boolean).length;
const hpFraction = (c) => {
    const max = c?.stats?.maxHealth ?? 0;
    return max > 0 ? (c.stats.currentHealth ?? 0) / max : 0;
};

/*
    Every test the language has. Adding one is an entry here and a control in the editor's condition
    builder, and nothing else: the readout reports per line, so a new test costs no reporting.
*/
export const TESTS = {
    hasCondition:      (subject, { arg }) => hasCondition(subject, arg),
    lacksCondition:    (subject, { arg }) => !hasCondition(subject, arg),
    conditionAtLeast:  (subject, { arg, value }) => conditionValue(subject, arg) >= value,
    resourceAtLeast:   (subject, { arg, value }) => {
        //arg names the pool: "focus", or a slot rank as a number
        const pool = subject?.resources;
        if (!pool) return true; //an untracked pool never stops a plan, the way it never stops a cast
        const left = arg === "focus" ? (pool.focus?.current ?? 0) : (pool.slots?.[arg]?.current ?? 0);
        return left >= value;
    },
    hpFractionBelow:   (subject, { value }) => hpFraction(subject) < value,
    hpFractionAbove:   (subject, { value }) => hpFraction(subject) > value,
    mapIndexIs:        (subject, { value }) => (subject?.mapAttacks ?? 0) === value,
    mapIndexAtMost:    (subject, { value }) => (subject?.mapAttacks ?? 0) <= value,
    /*
        The action economy, which planMode's clause list did not have and a finisher plan cannot be
        written without: spending panache on the first action of a turn throws the other two away, so
        "Finisher when this is the last action" is the line every swashbuckler actually wants. Found by
        the phase 0 probe, which could not express its own plan until this existed.
    */
    actionsLeftAtMost: (subject, { value }) => actionsLeft(subject) <= value,
    actionsLeftIs:     (subject, { value }) => actionsLeft(subject) === value,
};

//Tests that read the run rather than a creature
export const RUN_TESTS = {
    roundIs:         (state, { value }) => state.round === value,
    roundAtMost:     (state, { value }) => state.round <= value,
    roundAtLeast:    (state, { value }) => state.round >= value,
    alliesStanding:  (state, { value, actor }) =>
        state.combatants.filter(c => c.side === actor.side && !isOut(c, state.outRule)).length >= value,
    enemiesStanding: (state, { value, actor }) =>
        state.combatants.filter(c => c.side !== actor.side && !isOut(c, state.outRule)).length >= value,
};

export const CLAUSE_TESTS = Object.freeze([...Object.keys(TESTS), ...Object.keys(RUN_TESTS)]);
export const CLAUSE_SUBJECTS = Object.freeze(["self", "target", "run"]);

/*
    One clause. An unknown test is false rather than true: a plan carrying a clause this engine does
    not understand should hold its line back, not fire it on a rule nobody checked.
*/
export function clauseHolds(clause, { state, actor, targets = [] }) {
    if (clause?.subject === "run") {
        const test = RUN_TESTS[clause.test];
        return test ? !!test(state, { ...clause, actor }) : false;
    }
    const subject = clause?.subject === "target" ? targets[0] : actor;
    if (!subject) return false;
    const test = TESTS[clause?.test];
    return test ? !!test(subject, clause) : false;
}

//All of them, ANDed. An empty list means always.
export const guardHolds = (when, context) => (when ?? []).every(c => clauseHolds(c, context));

//What is wrong with a clause, for the editor to refuse it rather than store something unreadable
export function clauseProblem(clause) {
    if (!clause || typeof clause !== "object") return "a clause has to be an object";
    if (!CLAUSE_SUBJECTS.includes(clause.subject)) return `unknown subject "${clause.subject}"`;
    if (clause.subject === "run" && !RUN_TESTS[clause.test]) return `"${clause.test}" is not a test of the run`;
    if (clause.subject !== "run" && !TESTS[clause.test]) return `"${clause.test}" is not a test of a creature`;
    const needsArg = ["hasCondition", "lacksCondition", "conditionAtLeast", "resourceAtLeast"];
    if (needsArg.includes(clause.test) && !clause.arg) return `"${clause.test}" needs something to test for`;
    const needsValue = ["conditionAtLeast", "resourceAtLeast", "hpFractionBelow", "hpFractionAbove",
        "mapIndexIs", "mapIndexAtMost", "actionsLeftAtMost", "actionsLeftIs",
        "roundIs", "roundAtMost", "roundAtLeast", "alliesStanding", "enemiesStanding"];
    if (needsValue.includes(clause.test) && !Number.isFinite(clause.value)) return `"${clause.test}" needs a number`;
    return null;
}
