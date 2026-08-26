/*
    The words the editor's controls are made of, taken from the engine rather than retyped.

    This is the same argument as importing the turn machinery: a dropdown listing clauses the engine
    does not have, or missing ones it does, is a third copy of the rules that drifts silently. So the
    lists come from `clauses.js` and `targeting.js`, and what is written here is only the labels and
    which fields each test needs, because those are UI and the engine has no opinion about them.

    A test the engine has and this file has no label for is offered under its own id rather than
    hidden. Adding a clause to the language should leave the editor able to author it on the same day,
    badly labelled at worst.
*/

import { TESTS, RUN_TESTS, CLAUSE_SUBJECTS } from "../../../../backend/modules/encounter/plan/clauses.js";
import { TARGETING_RULES } from "../../../../backend/modules/encounter/plan/targeting.js";

export { CLAUSE_SUBJECTS, TARGETING_RULES };

//Which subject each test reads, so the builder does not offer "the round is 2" about a creature
export const RUN_TEST_IDS = Object.freeze(Object.keys(RUN_TESTS));
export const CREATURE_TEST_IDS = Object.freeze(Object.keys(TESTS));

/*
    What each test needs filled in beside it. `arg` names a thing (a condition, a resource pool),
    `value` is a number, and a test with neither is a question about the creature alone.
*/
export const CLAUSE_FIELDS = Object.freeze({
    hasCondition:      { arg: "condition" },
    lacksCondition:    { arg: "condition" },
    conditionAtLeast:  { arg: "condition", value: "count" },
    resourceAtLeast:   { arg: "pool", value: "count" },
    hpFractionBelow:   { value: "fraction" },
    hpFractionAbove:   { value: "fraction" },
    mapIndexIs:        { value: "count" },
    mapIndexAtMost:    { value: "count" },
    actionsLeftAtMost: { value: "count" },
    actionsLeftIs:     { value: "count" },
    roundIs:           { value: "count" },
    roundAtMost:       { value: "count" },
    roundAtLeast:      { value: "count" },
    alliesStanding:    { value: "count" },
    enemiesStanding:   { value: "count" },
});

const TEST_LABELS = {
    hasCondition: "has condition",
    lacksCondition: "does not have condition",
    conditionAtLeast: "condition is at least",
    resourceAtLeast: "has at least, of pool",
    hpFractionBelow: "hit points below fraction",
    hpFractionAbove: "hit points above fraction",
    mapIndexIs: "attacks made this turn is",
    mapIndexAtMost: "attacks made this turn at most",
    actionsLeftAtMost: "actions left at most",
    actionsLeftIs: "actions left is",
    roundIs: "the round is",
    roundAtMost: "the round is at most",
    roundAtLeast: "the round is at least",
    alliesStanding: "allies still standing at least",
    enemiesStanding: "enemies still standing at least",
};

export const labelForTest = (id) => TEST_LABELS[id] ?? id;

const TARGETING_LABELS = {
    self: "itself",
    namedSlot: "one named slot",
    randomEnemy: "a random enemy",
    lowestHP: "the enemy with the fewest hit points",
    lowestHPFraction: "the most wounded enemy, by fraction",
    lowestAC: "the enemy with the lowest AC",
    highestDamageDealt: "whichever enemy has dealt the most",
    mostRecentAttacker: "whoever hit this creature last",
    allEnemies: "every enemy",
    currentPrey: "its current prey",
};

export const labelForTargeting = (rule) => TARGETING_LABELS[rule] ?? rule;

//The tests a subject can be asked about: "run" reads the fight, the other two read a creature
export const testsFor = (subject) => (subject === "run" ? RUN_TEST_IDS : CREATURE_TEST_IDS);

export const SUBJECT_LABELS = Object.freeze({
    self: "this creature",
    target: "its target",
    run: "the fight",
});

export const DEGREES = Object.freeze([
    { id: "criticalSuccess", label: "Critical success" },
    { id: "success", label: "Success" },
    { id: "failure", label: "Failure" },
    { id: "criticalFailure", label: "Critical failure" },
]);

export const ONCE_OPTIONS = Object.freeze([
    { id: null, label: "as often as it can" },
    { id: "perTurn", label: "once a turn" },
    { id: "perEncounter", label: "once a fight" },
]);

export const ON_ILLEGAL_OPTIONS = Object.freeze([
    { id: "skip", label: "skip to the next line" },
    { id: "endTurn", label: "end the turn" },
]);

/*
    The assumptions a scenario declares, which are the board it does not model. Each is a chance except
    the range increment, which is which increment, and aoeCatches, which is a count of bodies.
*/
export const ASSUMPTIONS = Object.freeze([
    { id: "flanking", label: "Flanking", kind: "chance", about: "how often this creature has a flank on what it attacks" },
    { id: "spendsMoving", label: "Spends an action moving", kind: "chance", about: "how often a turn costs one of its three actions to get there" },
    { id: "inReach", label: "In reach", kind: "chance", about: "how often its melee target is close enough to hit" },
    { id: "rangeIncrement", label: "Range increment", kind: "increment", about: "which increment its ranged Strikes are taken at" },
    { id: "aoeCatches", label: "Bodies caught by an area", kind: "count", about: "how many creatures an area action lands on" },
]);

/*
    A degree a line was pinned to is a premise rather than a random variable, so it is not one of the
    dice modes: DICE_MODES presents avg, luck and choose as three peers, which is right for one roll
    resolved once and wrong inside a run. Under a loop luck is the loop, choose is a pin on one line,
    and avg is absent because its whole job is to collapse the distribution the loop exists to recover.
*/
export const AVG_IS_ABSENT =
    "Average is not one of the choices here. It exists to collapse a distribution into one number, "
    + "which is the distribution this mode runs a thousand fights to recover, so a plan step set to "
    + "average is run rolled. A line is rolled, or pinned to a degree you are treating as a premise.";

/*
    Said on the way in rather than discovered later. A single Strike against a known AC has a closed
    form, avg mode already computes it exactly, and an exact answer beats a sampled one that arrives
    later and wobbles.
*/
export const WHERE_THE_LOOP_IS_WRONG =
    "A thousand fights is the wrong tool for one roll. The four degrees of success are a closed form "
    + "and the calculator already gives them exactly. This is for what no closed form reaches: state "
    + "carried across rounds, the action economy, and what a plan does when the fight stops going the "
    + "way it was written for.";
