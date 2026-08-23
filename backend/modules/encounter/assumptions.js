/*
    The board, as declared numbers rather than as a grid.

    Section 4 of toDo.md settled that there is no board, and that was right for a simulator, where a
    person supplies the missing context every turn. A loop has no person, so what the board would have
    decided does not go away: it becomes an assumption, and an assumption nobody declared is a lie the
    readout tells quietly.

    Drawn once per turn, per creature, not once per attack. Real flanking is heavily autocorrelated: if
    you have flank on the first Strike of a turn you almost certainly have it on the second and third.
    Independent draws per attack would understate the variance and misprice everything that wants a
    whole turn to land, which is most of what a rogue or a swashbuckler does.

    Per creature rather than global, because the melee has flank and the archer does not, and one
    number for the room hands the archer a bonus it can never have.

    The payoff is that they sweep. Run at 0, 50 and 100 percent flank and see whether the answer flips.
    If it holds, the conclusion is robust and can be said to be. If it flips, the honest answer is "it
    depends where you stand", which is a better answer than a number that hid the dependency.
*/

import { PURPOSES, slotOf } from "./rng.js";
import { manageOffGuard } from "./commit.js";
import { spendActions } from "./turn.js";
import { idFactory, runPrefix } from "./ids.js";

export const ASSUMPTION_KEYS = Object.freeze([
    "flanking", "spendsMoving", "inReach", "rangeIncrement", "aoeCatches",
]);

//The source name a flanking off-guard is credited to: it is a position, so it credits nobody
const FLANKING_SOURCE = "flanking";

const chanceFor = (assumptions, key, slotId) => assumptions?.[key]?.[slotId] ?? 0;

/*
    Rolls this turn's draws for one creature and applies the two that change state. The rest are read
    at the point they matter: `inReach` when a melee line picks a target, `rangeIncrement` as an answer
    on a ranged Strike, `aoeCatches` when an area action resolves.
*/
export function drawForTurn({ combatants, actor, assumptions, rng, round, runIndex = 0 }) {
    const slotId = slotOf(actor);
    const stream = rng ? rng.for(slotId, PURPOSES.ASSUMPTION) : null;
    const draw = () => (stream ? stream.next() : Math.random());

    const drawn = {
        flanking: draw() < chanceFor(assumptions, "flanking", slotId),
        spendsMoving: draw() < chanceFor(assumptions, "spendsMoving", slotId),
        inReach: draw() < (assumptions?.inReach?.[slotId] ?? 1),
        rangeIncrement: assumptions?.rangeIncrement?.[slotId] ?? 1,
        aoeCatches: assumptions?.aoeCatches?.[slotId] ?? null,
    };

    let next = combatants;

    /*
        Flanking is worth two points of AC, which is a larger swing than most of the differences being
        measured, so it is applied as the off-guard it actually is rather than as a modifier: that way
        anything reading off-guard (a rogue's sneak attack) sees it too.
    */
    if (drawn.flanking) {
        //Named from the run, not the clock: the same seed has to produce the same fight down to the ids
        const newId = idFactory(runPrefix({ runIndex, round, actorId: actor.id, actionIndex: "flank" }));
        next = next.map(c => (c.side !== actor.side ? manageOffGuard(c, FLANKING_SOURCE, "add", { round, newId }) : c));
    } else {
        next = next.map(c => (c.side !== actor.side ? manageOffGuard(c, FLANKING_SOURCE, "remove") : c));
    }

    //A turn that spends an action moving has two left, which is the cost Tumble Through never paid
    if (drawn.spendsMoving) {
        next = spendActions({ combatants: next, actorId: actor.id, cost: 1 }).combatants;
    }

    return { combatants: next, drawn };
}

/*
    A melee line whose target the actor cannot reach this turn. Read rather than applied, because what
    it costs depends on the line: a plan with a ranged fallback under its melee line loses nothing, and
    that difference is the point of writing the fallback.
*/
export const canReach = (drawn, module) => {
    const isMelee = module?.category === "weapon" && !(module?.traits ?? []).some(t => t.name === "ranged");
    return !isMelee || drawn.inReach;
};

//The range increment answer a ranged Strike takes, when the line did not name one itself
export const rangeAnswerFor = (drawn, answers) =>
    Number.isFinite(answers?.rangeIncrement) ? answers.rangeIncrement : drawn.rangeIncrement;
