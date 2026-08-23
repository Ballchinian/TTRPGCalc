/*
    The turn and round machinery, lifted out of frontend/src/store/battleStore.js.

    It was in the store because that is where a played fight lives, and it stayed correct there. It
    cannot stay there for a loop: a thousand runs of a twenty action battle through the store is twenty
    thousand React settles, and the honest way to pay for that is one copy of the rules that both sides
    call rather than a second copy that will disagree with the first about when frightened steps down.

    Everything here is pure. It takes the combatants and hands back new ones, which is the shape
    `POST /api/battles` already has, so the live simulator drives it a turn at a time over the wire and
    the loop drives it in process.

    Two things got better on the way across rather than being copied. The extra action quickened grants
    is read off the effect module rather than a served list of global effects, and resistance and
    weakness go through the resolver's own `applyDamageModifiers` rather than the store's mirror of it.
    Both were duplicates that nothing held together.
*/

import { effectModules } from "../effects/effectModules/effectModules.js";
import { applyDamageModifiers } from "../resolveActionHelper/actionResolution.js";
import { applyDamageToPools } from "../../utility/hpPools.js";
import { PURPOSES, slotOf } from "./rng.js";

export const OFF_GUARD = "off-guard";

//Actions a creature refreshes with each round, before quickened, slowed and stunned adjust it
export const BASE_ACTIONS = 3;

//Default DC of a persistent damage recovery flat check
const RECOVERY_DC = 15;

//Durations that run out on the applying creature's turn, so they need to know whose turn that is
const ACTOR_CLOCK_DURATIONS = new Set(["endOfNextTurn", "startOfNextTurn", "sustained"]);

const byId = (combatants, id) => combatants.find(c => c.id === id) ?? null;
const mapOne = (combatants, id, fn) => combatants.map(c => (c.id === id ? fn(c) : c));

/*
    off-guard carries no duration of its own: it stands while any condition that granted it stands.
    Run after anything that removes effects. "manual" is a player-toggled source with no backing
    effect, so it survives every sweep.
*/
export function syncOffGuard(char) {
    const kept = new Set((char.effects ?? []).map(e => e.slug));
    const offGuardSources = (char.offGuardSources ?? []).filter(src => src === "manual" || kept.has(src));
    const effects = offGuardSources.length === 0
        ? (char.effects ?? []).filter(e => e.slug !== OFF_GUARD)
        : char.effects;
    return { ...char, effects, offGuardSources };
}

const isPersistent = (e) => e.slug?.startsWith("persistent ") && e.value > 0;

/*
    Everything PF2e times to the end of a creature's own turn: persistent damage lands, its recovery
    flat check is rolled, and the conditions that step down a level each turn (frightened, clumsy) do
    so. `flatChecks` collects the recovery rolls for the notification.
*/
function runTurnEnd(char, round, flatChecks, rng) {
    let workChar = char;

    const persistEffects = (char.effects ?? []).filter(isPersistent);
    if (persistEffects.length > 0) {
        const persistTotal = persistEffects.reduce((sum, e) => {
            const type = e.damageType ?? e.slug.replace("persistent ", "");
            return sum + applyDamageModifiers(e.value, type, char);
        }, 0);
        if (persistTotal > 0) {
            //Temp HP absorbs persistent damage before real HP
            workChar = { ...char, stats: { ...char.stats, ...applyDamageToPools(char.stats, persistTotal) } };
        }

        const toRemove = new Set();
        for (const e of persistEffects.filter(e => e.duration?.type === "flatCheck")) {
            const dc = e.duration?.dc ?? RECOVERY_DC;
            const roll = rng
                ? rng.for(slotOf(char), PURPOSES.RECOVERY).d20()
                : Math.floor(Math.random() * 20) + 1;
            const recovered = roll >= dc;
            flatChecks.push({
                charName: char.name,
                effectName: e.slug,
                amount: e.value,
                damageType: e.damageType ?? e.slug.replace("persistent ", ""),
                dc, roll, recovered,
            });
            if (recovered) toRemove.add(e.slug);
        }
        if (toRemove.size > 0) {
            workChar = { ...workChar, effects: (workChar.effects ?? []).filter(ef => !toRemove.has(ef.slug)) };
        }
    }

    const stepped = (workChar.effects ?? [])
        .map(e => (e.duration?.type === "decrement" ? { ...e, value: e.value - 1 } : e))
        .filter(e => e.duration?.type !== "decrement" || e.value > 0);

    //Stamped with the round so the round end knows not to tick this creature a second time
    return syncOffGuard({ ...workChar, effects: stepped, turnEndedRound: round });
}

const clearCurrentTurn = (c) => ({
    ...c,
    effects: (c.effects ?? []).filter(e => e.duration?.type !== "currentTurn"),
});

/*
    Ends one creature's turn. The tick is the part that changes numbers, so it is the part the
    auto-tracking setting governs and the part that must not run twice on a turn stepped back to.
    Clearing the turn's own conditions is neither: it is the boundary itself, and it happens to
    everyone whether or not anything is being tracked.
*/
export function endTurn({ combatants, round, actorId, settings = {}, rng = null }) {
    const ending = byId(combatants, actorId);
    if (!ending) return { combatants, flatChecks: [] };

    const auto = settings.autoDecrementConditions ?? true;
    const tickable = auto && ending.turnEndedRound !== round;
    const flatChecks = [];

    const next = combatants.map(c => {
        const cleared = clearCurrentTurn(c);
        return tickable && c.id === actorId ? runTurnEnd(cleared, round, flatChecks, rng) : cleared;
    });

    return { combatants: next, flatChecks };
}

/*
    Round-level bookkeeping: actions come back, the attack penalty and the once-per-turn riders reset,
    and the durations counted in rounds tick. The end-of-turn work belongs to endTurn, and only lands
    here for a creature the initiative order never reached (no order rolled, or a turn skipped by
    clicking straight past it).
*/
export function endRound({ combatants, round, settings = {}, rng = null }) {
    const auto = settings.autoDecrementConditions ?? true;
    const flatChecks = [];

    //Which conditions hand out extra actions, read from the effect definitions rather than named here
    const extraActionsBySlug = {};
    for (const [slug, mod] of Object.entries(effectModules)) {
        if (mod?.extraActions) extraActionsBySlug[slug] = mod.extraActions;
    }

    const processChar = (char) => {
        //Anyone the order reached already ticked on their own turn, stamped by runTurnEnd
        const owedTurnEnd = auto && char.turnEndedRound !== round;
        const workChar = owedTurnEnd ? runTurnEnd(char, round, flatChecks, rng) : char;

        const filteredEffects = auto
            ? (workChar.effects ?? [])
                .map(e => (e.duration?.type === "rounds"
                    ? { ...e, duration: { ...e.duration, remaining: (e.duration.remaining ?? 1) - 1 } }
                    : e))
                .filter(e => {
                    if (e.duration?.type === "endOfRound")        return false;
                    if (e.duration?.type === "currentTurn")       return false; //also clears at round end
                    if (e.duration?.type === "decrement")         return true;  //stepped down on its own turn
                    if (e.duration?.type === "rounds")            return (e.duration.remaining ?? 0) > 0;
                    if (e.duration?.type === "endOfNextTurn")     return true;
                    if (e.duration?.type === "startOfNextTurn")   return true;  //expires on the applier's turn
                    if (e.duration?.type === "sustained")         return true;  //same clock, unless sustained
                    if (e.duration?.type === "startOfTargetTurn") return true;  //expires on the target's turn
                    if (e.duration?.type === "manual")            return true;
                    if (e.duration?.type === "flatCheck")         return true;  //stays until the check passes
                    return false; //unknown type, drop rather than accumulate forever
                })
            : workChar.effects ?? [];

        const { effects: finalEffects, offGuardSources } = syncOffGuard({ ...workChar, effects: filteredEffects });

        /*
            Start-of-turn actions. Quickened hands its extra action out before stunned and slowed take
            theirs away: the other order leaves a quickened, slowed 1 creature on two actions rather
            than the three PF2e gives it.
        */
        const extraActions = finalEffects.reduce((sum, e) => sum + (extraActionsBySlug[e.slug] ?? 0), 0);
        const actionsRemaining = Array(BASE_ACTIONS + extraActions).fill(true);
        let updatedEffects = finalEffects;
        const stunnedVal = finalEffects.find(e => e.slug === "stunned")?.value ?? 0;
        const slowedVal = finalEffects.find(e => e.slug === "slowed")?.value ?? 0;
        const actionsLost = Math.min(Math.max(stunnedVal, slowedVal), actionsRemaining.length);
        if (actionsLost > 0) {
            for (let i = 0; i < actionsLost; i++) {
                const idx = actionsRemaining.lastIndexOf(true);
                if (idx !== -1) actionsRemaining[idx] = false;
            }
            if (stunnedVal > 0) {
                const newStunned = stunnedVal - actionsLost;
                updatedEffects = newStunned <= 0
                    ? finalEffects.filter(e => e.slug !== "stunned")
                    : finalEffects.map(e => (e.slug === "stunned" ? { ...e, value: newStunned } : e));
            }
        }

        return {
            ...workChar,
            actionsRemaining,
            mapAttacks: 0,
            spentRiders: [],
            effects: updatedEffects,
            offGuardSources,
            //Cleared rather than left at the old round so the stamp only ever means "this round"
            turnEndedRound: null,
        };
    };

    return { combatants: combatants.map(processChar), round: (round ?? 1) + 1, flatChecks };
}

/*
    The start of a creature's turn: the conditions timed to run out on it, and the previous actor's
    per-turn ledger being cleared. Live these surface as a notification a person dismisses, which is
    why they sat in the store's card-click handler; headless they are just expiry, so they are reported
    and the caller decides whether anyone is shown them.
*/
export function startTurn({ combatants, round, actorId, previousActorId = null, settings = {} }) {
    const auto = settings.autoDecrementConditions ?? true;
    let next = combatants;

    if (previousActorId && previousActorId !== actorId) {
        //MAP and the spent once-per-turn riders belong to the turn that just ended
        next = mapOne(next, previousActorId, c => ({ ...c, mapAttacks: 0, spentRiders: [] }));
        //Conditions belonging to the previous actor's turn go with it
        next = next.map(clearCurrentTurn);
    }

    const expiring = [];
    if (auto) {
        for (const char of next) {
            for (const effect of char.effects ?? []) {
                /*
                    Sustained runs on the endOfNextTurn clock; it just offers the caster a way to push
                    it on. startOfNextTurn shares the trigger but is already over by the time the
                    prompt appears, which is what expiresNow says.
                */
                if (ACTOR_CLOCK_DURATIONS.has(effect.duration?.type)
                    && effect.duration.actorId === actorId
                    && effect.duration.appliedRound < round) {
                    expiring.push({
                        charId: char.id, charName: char.name, charSide: char.side,
                        effectName: effect.slug, effectNumber: effect.value,
                        actorName: effect.duration.actorName,
                        sustained: effect.duration.type === "sustained",
                        expiresNow: effect.duration.type === "startOfNextTurn",
                    });
                }
                //startOfTargetTurn expires at the start of the afflicted creature's turn
                if (effect.duration?.type === "startOfTargetTurn"
                    && char.id === actorId
                    && (effect.duration.appliedRound ?? round) < round) {
                    expiring.push({
                        charId: char.id, charName: char.name, charSide: char.side,
                        effectName: effect.slug, effectNumber: effect.value, actorName: char.name,
                    });
                }
            }
        }
    }

    return { combatants: next, expiring };
}

/*
    Conditions bought on the promise of doing nothing obvious. Create a Diversion's hidden lasts "until
    you do anything other than Step, Hide or Sneak", and none of those three is an action this app
    resolves, so anything it does resolve ends them.

    Takes the instance ids the actor held before the action rather than reading the flag fresh, so the
    action that applies one is not also the action that ends it.
*/
export function takeObviousAction({ combatants, actorId, instanceIds }) {
    if (!instanceIds?.length) return { combatants };
    const spent = new Set(instanceIds);
    return {
        combatants: mapOne(combatants, actorId, c => {
            const effects = (c.effects ?? []).filter(e => !spent.has(e.source?.instanceId));
            return effects.length === (c.effects ?? []).length ? c : syncOffGuard({ ...c, effects });
        }),
    };
}

//Spends `cost` of the actor's actions, taking them off the end the way the store does
export function spendActions({ combatants, actorId, cost }) {
    return {
        combatants: mapOne(combatants, actorId, c => {
            const next = [...(c.actionsRemaining ?? [])];
            for (let i = 0; i < cost; i++) {
                const idx = next.lastIndexOf(true);
                if (idx !== -1) next[idx] = false;
            }
            return { ...c, actionsRemaining: next };
        }),
    };
}
