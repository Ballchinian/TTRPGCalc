/*
    Who a line aims at.

    One field, and it is what makes the foes work without an opponent AI. The same rule set serves both
    sides, so there is no separate concept of foe behaviour to build or to argue about, and the party
    composition question becomes answerable: "the same damage spread over more bodies drops nobody,
    concentrated on two it drops someone in round three" is a difference these rules can express and a
    named target cannot.

    Everything resolves over creatures still in the fight, so a plan never aims at a corpse. That is
    the rule the recorded-sequence model could not keep: a step naming a hero cannot cope with that
    hero being down, and in a thousand runs they will be.
*/

import { isOut } from "../outcome.js";
import { PURPOSES, slotOf } from "../rng.js";
import { getAutoRiders } from "../../../data/classFeatures.js";

export const TARGETING_RULES = Object.freeze([
    "self",
    "namedSlot",
    "randomEnemy",
    "lowestHP",
    "lowestHPFraction",
    "lowestAC",
    "highestDamageDealt",
    "mostRecentAttacker",
    "allEnemies",
    "currentPrey",
]);

const statOf = (c, name) => c?.stats?.attributes?.[name] ?? c?.stats?.[name] ?? 0;
const hpFraction = (c) => {
    const max = c?.stats?.maxHealth ?? 0;
    return max > 0 ? (c.stats.currentHealth ?? 0) / max : 1;
};
const least = (list, of) => list.reduce((best, c) => (of(c) < of(best) ? c : best));
const most = (list, of) => list.reduce((best, c) => (of(c) > of(best) ? c : best));

/*
    state carries what the rules need beyond the combatants themselves: the round's rng for the random
    pick, how much each creature has dealt for "whoever hit hardest", and who last hit whom.
*/
export function resolveTargets(targeting, { state, actor }) {
    const rule = typeof targeting === "string" ? targeting : targeting?.rule;
    const living = state.combatants.filter(c => !isOut(c, state.outRule));
    const enemies = living.filter(c => c.side !== actor.side);
    const allies = living.filter(c => c.side === actor.side);

    switch (rule) {
        case "self":
            return isOut(actor, state.outRule) ? [] : [actor];

        case "namedSlot": {
            const wanted = targeting?.slotId;
            return living.filter(c => slotOf(c) === wanted);
        }

        case "randomEnemy": {
            if (enemies.length === 0) return [];
            //Its own purpose, so an arm that picks differently does not shift anyone's attack rolls
            const draw = state.rng
                ? state.rng.for(slotOf(actor), PURPOSES.TARGET_PICK).next()
                : Math.random();
            return [enemies[Math.min(enemies.length - 1, Math.floor(draw * enemies.length))]];
        }

        case "lowestHP":
            return enemies.length ? [least(enemies, c => c.stats.currentHealth ?? 0)] : [];

        //The one that actually finishes creatures off, when a big one and a small one are both hurt
        case "lowestHPFraction":
            return enemies.length ? [least(enemies, hpFraction)] : [];

        case "lowestAC":
            return enemies.length ? [least(enemies, c => statOf(c, "ac"))] : [];

        case "highestDamageDealt": {
            if (enemies.length === 0) return [];
            const dealt = state.damageByActor ?? {};
            return [most(enemies, c => dealt[c.id] ?? 0)];
        }

        case "mostRecentAttacker": {
            const attackerId = (state.lastAttackerOf ?? {})[actor.id];
            const attacker = attackerId ? enemies.find(c => c.id === attackerId) : null;
            //Nobody has hit this creature yet, so fall back rather than doing nothing at all
            return attacker ? [attacker] : (enemies.length ? [enemies[0]] : []);
        }

        case "allEnemies":
            return enemies;

        /*
            The creature this actor's own rider is looking for, which is a resource rather than a
            position: the ranger's hunted prey is a condition Hunt Prey applied, so a plan can say
            "keep hitting the one I marked" without naming it.

            The slug comes off the actor's autoRiders rather than being written here. Hardcoding it
            got the string wrong once already ("hunted prey" for `hunted-prey`), and reading the
            registry also means any other class whose rider marks a target gets the rule for free.
        */
        case "currentPrey": {
            const wanted = getAutoRiders(actor?.classOption)
                .map(r => r.requiresTargetCondition)
                .filter(Boolean);
            const marked = wanted.length
                ? enemies.filter(c => (c.effects ?? []).some(e => wanted.includes(e.slug)))
                : [];
            return marked.length ? [marked[0]] : (enemies.length ? [enemies[0]] : []);
        }

        default:
            void allies;
            return enemies.length ? [enemies[0]] : [];
    }
}

//What is wrong with a targeting rule, for the editor to refuse rather than store
export function targetingProblem(targeting) {
    const rule = typeof targeting === "string" ? targeting : targeting?.rule;
    if (!TARGETING_RULES.includes(rule)) return `unknown targeting rule "${rule}"`;
    if (rule === "namedSlot" && !targeting?.slotId) return "namedSlot has to name a slot";
    return null;
}
