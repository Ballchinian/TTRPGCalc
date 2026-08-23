/*
    Turning a played fight into a draft priority list.

    This is where the app's plans come from. Authoring twelve lines from a blank editor is the forty
    five minutes that makes the whole mode a cul-de-sac; playing a fight and being handed a list is the
    ninety seconds that does not.

    It drafts a list, and does not produce a script. Each action taken becomes a line in the order it
    was first taken, carrying the state gate that explains why it happened there. A recording is a
    sequence and a sequence cannot survive a thousand divergent runs, so what is kept from the playing
    is the *set* of things done and the reasons behind them, not their positions.

    The gates are derived from what each action does rather than from a list of action names kept here.
    Demoralize applies frightened to its target, so its gate is "the target is not already frightened";
    Rage applies rage to the actor, so its gate is "not already raging". That is one rule covering
    every action in the app, including ones added after this file, and it is also what the player would
    have done: re-Demoralizing something already frightened is a wasted action in a run and was a
    wasted action at the table.
*/

import { getStrikeRider } from "../../../data/classFeatures.js";
import { normaliseLine } from "./select.js";

//Where an effect lands, in the vocabulary a clause uses
const subjectOf = (effect) => (effect?.target === "activeActor" ? "self" : "target");

/*
    Every condition an action can apply, across all of its outcomes. A roll-based action keeps them
    under `outcomes`, an automatic one under `effects`, and both are read: what matters is what the
    action is for, not how it resolves.
*/
export function conditionsAppliedBy(module) {
    if (!module || typeof module !== "object") return [];
    const fromOutcomes = Object.values(module.outcomes ?? {})
        .flatMap(o => o?.effects ?? []);
    const all = [...(module.effects ?? []), ...fromOutcomes];
    const seen = new Map();
    for (const e of all) {
        if (e?.type !== "addCondition" || !e.condition) continue;
        //A condition applied on several outcomes is one gate, not three
        if (!seen.has(e.condition)) seen.set(e.condition, { slug: e.condition, subject: subjectOf(e) });
    }
    return [...seen.values()];
}

/*
    The gate that explains why an action was taken when it was.

    Only one, and the first found: two gates ANDed is a narrower line than anything that was actually
    observed, and a draft that over-fits the fight it came from is the script model wearing a list's
    clothes.
*/
function gateFor({ module, answers, classOption }) {
    //A rider that needs a resource is the reason the line fired: the Finisher needs panache
    const chosen = typeof answers?.strikeRider === "string" ? answers.strikeRider : answers?.strikeRider?.optionId;
    if (chosen) {
        const option = getStrikeRider(classOption)?.options?.find(o => o.id === chosen);
        if (option?.requiresCondition) {
            return { subject: "self", test: "hasCondition", arg: option.requiresCondition };
        }
    }

    //Otherwise the condition it applies, which it has no reason to apply twice
    const applied = conditionsAppliedBy(module);
    if (applied.length === 1) {
        return { subject: applied[0].subject, test: "lacksCondition", arg: applied[0].slug };
    }

    return null;
}

const keyOf = (take) => `${take.actionType}:${take.actionName}:${JSON.stringify(take.answers ?? {})}`;

//A line id has to be stable and readable, because the line table prints it back at the author
const idFor = (take, n) => {
    const slug = String(take.actionName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return n === 0 ? slug : `${slug}-${n + 1}`;
};

/*
    Drafts one actor's list from the takes recorded for them.

    `takes` is what the live path recorded, in order: { round, actionName, actionType, answers,
    bonuses, targetIds, actionsLeftBefore, targetWasOnlyEnemy }.

    Returns the lines and, separately, the notes: things the recording suggests but that the drafter
    will not decide on its own. A `once` flag guessed wrong silently changes what the plan means, so it
    is offered rather than applied.
*/
export function draftPlan(takes, { catalog, classOption = null } = {}) {
    const byKey = new Map();

    for (const take of takes ?? []) {
        const key = keyOf(take);
        const existing = byKey.get(key);
        if (existing) {
            existing.takes.push(take);
            continue;
        }
        byKey.set(key, { take, takes: [take] });
    }

    const lines = [];
    const notes = [];
    const usedIds = new Map();

    for (const { take, takes: group } of byKey.values()) {
        const module = catalog?.lookup(take.actionName, take.actionType, classOption) ?? null;
        const n = usedIds.get(take.actionName) ?? 0;
        usedIds.set(take.actionName, n + 1);
        const id = idFor(take, n);

        const gate = gateFor({ module, answers: take.answers, classOption });
        const when = gate ? [gate] : [];

        /*
            A round clause only where nothing else explains why it happened then. It is the weakest
            kind of gate, because it is a position in disguise, so it is the last resort rather than
            the default the recording would naturally suggest.
        */
        const rounds = new Set(group.map(t => t.round));
        if (!gate && rounds.size === 1 && group.length === 1 && [...rounds][0] === 1) {
            when.push({ subject: "run", test: "roundIs", value: 1 });
            notes.push({ lineId: id, note: "taken once, in round 1, and nothing about the state explains why: the round clause is a guess" });
        }

        /*
            An action always taken as the last of its turn is usually one that ends the turn on
            purpose: a Finisher spent first throws the other two actions away. Noted rather than
            applied, because "always" over three observed turns is not much of an always.
        */
        const everLast = group.every(t => (t.actionsLeftBefore ?? 3) <= 1);
        if (everLast && group.length > 1) {
            notes.push({ lineId: id, note: "only ever taken as the last action of a turn: consider an actionsLeftAtMost clause" });
        }

        if (group.length === 1 && gate === null) {
            notes.push({ lineId: id, note: "taken once in the whole fight: consider once perEncounter" });
        }

        lines.push(normaliseLine({
            id,
            action: { name: take.actionName, type: take.actionType },
            targeting: take.targeting ?? (module?.targetType === "self" ? "self" : "lowestHP"),
            answers: take.answers ?? {},
            when,
            ...(take.bonuses ? { bonuses: take.bonuses } : {}),
        }));
    }

    /*
        Targeting is not inferred from who was hit. One fight against one creature says nothing about
        whether the author meant "the weakest one" or "the one I marked", and guessing produces a plan
        that behaves differently the moment a second foe appears, for a reason nobody wrote down.
    */
    if (lines.some(l => l.targeting === "lowestHP")) {
        notes.push({ lineId: null, note: "targeting defaulted to the weakest enemy: one fight cannot say who you would have picked" });
    }

    return { plan: { lines }, notes, draft: true };
}
