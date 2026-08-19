import { aggregateTargets } from "../../utils/buildRecapEntry";

/*
    Narrowing a long recap down to the question being asked. A six-round fight between two parties is
    a wall of indented rows, and the debuff question is nearly always about one caster, one target or
    one condition.

    Filtering by target is the only one that reaches inside an entry: an area spell that caught four
    creatures is shown as the one target asked about, and the entry's totals are restated from the
    targets that are left (aggregateTargets) rather than left quoting the whole action.
*/

export const NO_FILTER = {
    actor: "",
    target: "",
    action: "",
    condition: "",
    roundFrom: "",
    roundTo: "",
};

//Actors are keyed on id where there is one: a rename must not split one combatant into two options
export const actorKey = (entry) => entry.actorId ?? entry.actorName ?? "";

//Every condition name an entry touches, whether it was applied by it or modified its damage
function conditionNames(entry) {
    const names = new Set(Object.keys(entry.conditionBreakdown ?? {}));
    (entry.conditionsApplied ?? []).forEach(c => c.conditionName && names.add(c.conditionName));
    (entry.targets ?? []).forEach(t => {
        (t.perConditionImpacts ?? []).forEach(i => i.conditionName && names.add(i.conditionName));
    });
    return names;
}

//What the filter controls can offer, taken from the recap itself so nothing unselectable is listed
export function filterOptions(recapHistory = {}) {
    const actors = new Map();
    const targets = new Set();
    const actions = new Set();
    const conditions = new Set();
    const rounds = Object.keys(recapHistory).map(Number).sort((a, b) => a - b);

    rounds.forEach(round => {
        (recapHistory[round] ?? []).forEach(entry => {
            const key = actorKey(entry);
            if (key && !actors.has(key)) actors.set(key, entry.actorName ?? key);
            if (entry.actionName) actions.add(entry.actionName);
            (entry.targets ?? []).forEach(t => t.name && targets.add(t.name));
            conditionNames(entry).forEach(n => conditions.add(n));
        });
    });

    const sorted = (set) => [...set].sort((a, b) => a.localeCompare(b));
    return {
        actors: [...actors].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
        targets: sorted(targets),
        actions: sorted(actions),
        conditions: sorted(conditions),
        firstRound: rounds[0] ?? null,
        lastRound: rounds[rounds.length - 1] ?? null,
    };
}

export function isFiltering(filter = NO_FILTER) {
    return Object.keys(NO_FILTER).some(k => (filter[k] ?? "") !== "");
}

function withinRounds(round, filter) {
    const from = filter.roundFrom === "" ? null : Number(filter.roundFrom);
    const to = filter.roundTo === "" ? null : Number(filter.roundTo);
    if (from !== null && Number.isFinite(from) && round < from) return false;
    if (to !== null && Number.isFinite(to) && round > to) return false;
    return true;
}

/*
    Returns a recapHistory of the same shape, holding only what matches. Rounds left with no entries
    are dropped rather than shown empty, so the accordion does not fill with headings for nothing.
*/
export function filterRecap(recapHistory = {}, filter = NO_FILTER) {
    if (!isFiltering(filter)) return recapHistory;

    const result = {};
    Object.keys(recapHistory).map(Number).forEach(round => {
        if (!withinRounds(round, filter)) return;

        const kept = (recapHistory[round] ?? []).reduce((acc, entry) => {
            if (filter.actor && actorKey(entry) !== filter.actor) return acc;
            if (filter.action && entry.actionName !== filter.action) return acc;
            if (filter.condition && !conditionNames(entry).has(filter.condition)) return acc;

            if (!filter.target) { acc.push(entry); return acc; }

            const targets = (entry.targets ?? []).filter(t => t.name === filter.target);
            if (targets.length === 0) return acc;
            acc.push({
                ...entry,
                targets,
                ...aggregateTargets(targets),
                conditionsApplied: (entry.conditionsApplied ?? []).filter(c => c.targetName === filter.target),
            });
            return acc;
        }, []);

        if (kept.length > 0) result[round] = kept;
    });
    return result;
}

//"3 of 11 actions" for the line under the filter controls
export function countActions(recapHistory = {}) {
    return Object.values(recapHistory).reduce((sum, entries) => sum + (entries?.length ?? 0), 0);
}
