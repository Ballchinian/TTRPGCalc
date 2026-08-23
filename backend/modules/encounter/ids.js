/*
    Instance ids that come from the run rather than from the clock.

    Condition ids change no outcome, which is why they were `Date.now()` plus `Math.random()` and why
    nobody minded. They are also exactly what an ablation has to name to say which Demoralize it took
    out, and two runs of the same seed have to produce the same fight down to the ids or a diff between
    them is unreadable.

    A counter rather than a hash of what is being stamped: one action can apply the same condition to
    two creatures in the same round, and those two applications have to stay separable.
*/

/*
    An id factory for one resolve. `prefix` places it in the run: (runIndex, round, actorId,
    actionIndex) is enough for the address to be unique, and the counter separates applications inside
    the one call. Passed as options.newId, and absent in live play, where the clock is fine.
*/
export function idFactory(prefix) {
    let n = 0;
    return (slug) => `${slug}-${prefix}-${n++}`;
}

//The prefix an engine run stamps onto everything one action applies
export const runPrefix = ({ runIndex = 0, round = 1, actorId = "?", actionIndex = 0 }) =>
    `r${runIndex}.${round}.${actorId}.${actionIndex}`;
