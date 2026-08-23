/*
    The questions a confirm modal puts to a person, as data.

    Each one is bespoke today: a component, a named parameter through resolveTurn, a field on the
    request body, a branch in battleController. Plan mode adds two more surfaces to every one of them,
    a field on the line and a control in the editor, so a question added and not carried through all
    five does not break anything visibly. It resolves a different action than the author wrote, which
    looks exactly like a correct distribution.

    So: one registry, three consumers. The live modal renders from it, the plan line stores
    answers[id] with no named fields to add, and the editor renders the same controls through
    POST /api/plans/options.

    What is NOT here is as deliberate as what is. The target visibility roll and the grabbed manipulate
    check are dice, not decisions: live they are modals showing a roll nobody chose, and in a loop they
    are draws off the rng. They are gates, they live in legality.js, and no line ever answers them.
*/

import { eligibleStrikeRider, traitProfileOf } from "./legality.js";
import { MAX_RANGE_INCREMENTS } from "../resolveActionHelper/formatAction.js";
import { GRIP_ONE_HAND, GRIP_TWO_HANDS } from "../actions/traitModules/traitModules.js";

const isWeapon = (action) => action?.category === "weapon";
const isSpell = (action) => action?.category === "spell";
const traitData = (action, name) => (action?.traits ?? []).find(t => t.name === name)?.data ?? null;

/*
    Order matters only for where the controls appear, and this is the order the Attack Options modal
    already asks in: what the Strike is, then what it is made with, then where it is made from.
*/
export const QUESTIONS = [
    {
        id: "strikeRider",
        label: "Strike",
        appliesTo: (action, actor) => isWeapon(action) && !!eligibleStrikeRider(actor, action),
        options: (action, actor) => eligibleStrikeRider(actor, action).options.map(o => ({
            id: o.id, label: o.label, ...(o.spentReason && { disabled: true, reason: o.spentReason }),
        })),
        //The registry's own default, which is the option the class marks as the ordinary one
        default: (action, actor) => {
            const options = eligibleStrikeRider(actor, action).options;
            return (options.find(o => o.default) ?? options[0]).id;
        },
        //A rider is chosen as an object because the resolver validates the id against the registry
        ride: (payload, value) => ({ ...payload, strikeRider: typeof value === "string" ? { optionId: value } : value }),
    },
    {
        id: "versatileDamageType",
        label: "Damage type",
        appliesTo: (action) => isWeapon(action) && !!traitData(action, "versatile")?.damageType,
        options: (action) => {
            const base = action.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType;
            const alternate = traitData(action, "versatile").damageType;
            return [base, alternate].filter(Boolean).map(t => ({ id: t, label: t }));
        },
        default: (action) => action.outcomes?.success?.effects?.find(e => e.type === "damage")?.damageType ?? null,
        ride: (payload, value) => ({ ...payload, versatileDamageType: value }),
    },
    {
        id: "grip",
        label: "Hands",
        //Only a weapon whose dice or fatal die change with the grip is worth asking about
        appliesTo: (action) => {
            if (!isWeapon(action)) return false;
            const profile = traitProfileOf(action);
            return !!profile.twoHandDie || !!profile.fatalAimDie;
        },
        options: () => [
            { id: GRIP_ONE_HAND, label: "One hand" },
            { id: GRIP_TWO_HANDS, label: "Two hands" },
        ],
        default: (action) => traitProfileOf(action).storedGrip ?? GRIP_ONE_HAND,
        ride: (payload, value) => ({ ...payload, grip: value }),
    },
    {
        id: "rangeIncrement",
        label: "Range",
        //Nothing knows how far apart two creatures are, so the increment is the attacker's answer
        appliesTo: (action) => {
            if (!isWeapon(action)) return false;
            const profile = traitProfileOf(action);
            return profile.ranged || profile.thrown;
        },
        options: () => Array.from({ length: MAX_RANGE_INCREMENTS }, (_, i) => ({
            id: i + 1,
            label: i === 0 ? "First increment" : `Increment ${i + 1} (-${2 * i})`,
        })),
        default: () => 1,
        ride: (payload, value) => ({ ...payload, rangeIncrement: value }),
    },
    {
        id: "movedBeforeStrike",
        label: "Moved 10 feet first",
        //Jousting buys its extra die with movement, which only the attacker can vouch for
        appliesTo: (action) => isWeapon(action) && !!traitProfileOf(action).joustingDie,
        options: () => [{ id: true, label: "Yes" }, { id: false, label: "No" }],
        default: () => false,
        ride: (payload, value) => ({ ...payload, movedBeforeStrike: value === true }),
    },
    {
        id: "castRank",
        label: "Cast at rank",
        //A cantrip works its rank out from the caster's level, so nobody is asked about it
        appliesTo: (action) => isSpell(action) && (action.rank ?? 0) > 0,
        options: (action) => {
            const base = action.rank ?? 1;
            return Array.from({ length: Math.max(0, 10 - base + 1) }, (_, i) => ({
                id: base + i, label: `Rank ${base + i}`,
            }));
        },
        default: (action) => action.rank ?? 1,
        ride: (payload, value) => ({ ...payload, castRank: value }),
    },
    {
        /*
            Derived rather than asked: it comes off the character's own crit spec toggle and the
            weapon's group, so it has no control anywhere. It is in the registry because the request
            carries it, and the shape test's whole job is that everything the request carries is here.
        */
        id: "critSpecGroup",
        label: "Critical specialisation",
        appliesTo: (action, actor) => isWeapon(action) && !!actor?.critSpec && !!action.group,
        options: (action) => [{ id: action.group, label: action.group }],
        default: (action) => action.group ?? null,
        derived: true,
        ride: (payload, value) => ({ ...payload, critSpecGroup: value }),
    },
];

const BY_ID = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));

export const questionById = (id) => BY_ID[id] ?? null;

//Every question that applies to this action for this actor, with its options and its default
export function questionsFor(action, actor) {
    return QUESTIONS.filter(q => q.appliesTo(action, actor)).map(q => ({
        id: q.id,
        label: q.label,
        derived: q.derived ?? false,
        options: q.options(action, actor),
        default: q.default(action, actor),
    }));
}

/*
    The answers a line is missing. Plan mode refuses to run a line with an unanswered applicable
    question and names it, rather than defaulting it: defaulting is exactly how a plan comes to mean
    something the author did not write. A derived question answers itself, so it is never missing.
*/
export function unansweredFor(action, actor, answers = {}) {
    return QUESTIONS
        .filter(q => !q.derived && q.appliesTo(action, actor) && answers[q.id] === undefined)
        .map(q => q.id);
}

//The answers turned back into the request body the resolver already reads
export function rideAnswers(answers = {}, action = null, actor = null) {
    let payload = {};
    for (const q of QUESTIONS) {
        const given = answers[q.id];
        if (given !== undefined) { payload = q.ride(payload, given); continue; }
        //A derived question fills itself in, which is what keeps critSpecGroup off every line
        if (q.derived && action && q.appliesTo(action, actor)) payload = q.ride(payload, q.default(action, actor));
    }
    return payload;
}

//Names the request body may carry that are not answers to a question, for the shape test to allow
export const REQUEST_INFRASTRUCTURE = Object.freeze([
    "activeActor", "targetCharacters", "action", "diceMode",
    "offensiveBonuses", "characterDefensiveBonuses", "round",
]);
