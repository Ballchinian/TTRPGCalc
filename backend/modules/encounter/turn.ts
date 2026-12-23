/*
    The turn and round machinery, one copy that the live store and the worth comparison both call, so
    they cannot disagree about when frightened steps down.

    Everything here is pure. It takes the combatants and hands back new ones.

    The extra action quickened grants is read off the effect module, and resistance and weakness go
    through the resolver's own `applyDamageModifiers`, so neither rule has a second copy here.
*/

import { effectModules } from "../effects/effectModules/effectModules.ts";
import { applyDamageModifiers } from "../resolveActionHelper/actionResolution.ts";
import { applyDamageToPools } from "../../utility/hpPools.ts";
import { PURPOSES, slotOf, type DiceStream, type Purpose } from "./rng.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { AppliedCondition, DurationType, Side } from "../../types/condition.ts";

//The one die the end of a turn rolls
interface RecoveryRng {
    for(slotId: string, purpose: Purpose): Pick<DiceStream, "d20">;
}

interface Settings {
    autoDecrementConditions?: boolean;
}

//A roll to shake off persistent damage, as the notification shows it
export interface RecoveryCheck {
    charName: string;
    effectName: string;
    amount: number;
    damageType: string;
    dc: number;
    roll: number;
    recovered: boolean;
}

export interface ExpiryNotice {
    charId: string;
    charName: string;
    charSide: Side;
    effectName: string;
    effectNumber: number;
    actorName?: string;
    sustained?: boolean;
    expiresNow?: boolean;
}

export const OFF_GUARD = "off-guard";

//Actions a creature refreshes with each round, before quickened, slowed and stunned adjust it
export const BASE_ACTIONS = 3;

//Default DC of a persistent damage recovery flat check
const RECOVERY_DC = 15;

const byId = (combatants: Combatant[], id: string) => combatants.find(c => c.id === id) ?? null;
const mapOne = (combatants: Combatant[], id: string, fn: (c: Combatant) => Combatant) => combatants.map(c => (c.id === id ? fn(c) : c));

/*
    off-guard carries no duration of its own: it stands while any condition that granted it stands.
    Run after anything that removes effects. "manual" is a player-toggled source with no backing
    effect, so it survives every sweep.
*/
export function syncOffGuard(char: Combatant): Combatant {
    const kept = new Set((char.effects ?? []).map(e => e.slug));
    const offGuardSources = (char.offGuardSources ?? []).filter(src => src === "manual" || kept.has(src));
    const effects = offGuardSources.length === 0
        ? (char.effects ?? []).filter(e => e.slug !== OFF_GUARD)
        : char.effects;
    return { ...char, effects, offGuardSources };
}

const isPersistent = (e: AppliedCondition) => e.slug?.startsWith("persistent ") && e.value > 0;

/*
    Everything PF2e times to the end of a creature's own turn: persistent damage lands, its recovery
    flat check is rolled, and the conditions that step down a level each turn (frightened, clumsy) do
    so. `flatChecks` collects the recovery rolls for the notification.
*/
function runTurnEnd(char: Combatant, round: number, flatChecks: RecoveryCheck[], rng: RecoveryRng | null): Combatant {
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

        const toRemove = new Set<string>();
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

const clearCurrentTurn = (c: Combatant): Combatant => ({
    ...c,
    effects: (c.effects ?? []).filter(e => e.duration?.type !== "currentTurn"),
});

/*
    Ends one creature's turn. The tick is the part that changes numbers, so it is the part the
    auto-tracking setting governs and the part that must not run twice on a turn stepped back to.
    Clearing the turn's own conditions is neither: it is the boundary itself, and it happens to
    everyone whether or not anything is being tracked.
*/
export function endTurn({ combatants, round, actorId, settings = {}, rng = null }: {
    combatants: Combatant[]; round: number; actorId: string; settings?: Settings; rng?: RecoveryRng | null;
}): { combatants: Combatant[]; flatChecks: RecoveryCheck[] } {
    const ending = byId(combatants, actorId);
    if (!ending) return { combatants, flatChecks: [] };

    const auto = settings.autoDecrementConditions ?? true;
    const tickable = auto && ending.turnEndedRound !== round;
    const flatChecks: RecoveryCheck[] = [];

    const next = combatants.map(c => {
        const cleared = clearCurrentTurn(c);
        return tickable && c.id === actorId ? runTurnEnd(cleared, round, flatChecks, rng) : cleared;
    });

    return { combatants: next, flatChecks };
}

//Durations the round boundary leaves alone: each ends on a turn, on a check, or by hand
const OUTLIVES_ROUND = new Set<DurationType | undefined>([
    "decrement", "endOfNextTurn", "startOfNextTurn", "sustained", "startOfTargetTurn", "manual", "flatCheck",
]);

const outlivesRound = (e: AppliedCondition) => {
    //Off-guard has no duration of its own. syncOffGuard drops it when nothing grants it any more
    if (e.slug === OFF_GUARD && !e.duration) return true;
    return e.duration?.type === "rounds" ? (e.duration.remaining ?? 0) > 0 : OUTLIVES_ROUND.has(e.duration?.type);
};

//Ticks the durations counted in rounds. An unknown type is dropped rather than left to accumulate
export const tickRoundDurations = (effects: AppliedCondition[] | undefined) => (effects ?? [])
    .map((e): AppliedCondition => (e.duration?.type === "rounds"
        ? { ...e, duration: { ...e.duration, remaining: (e.duration.remaining ?? 1) - 1 } }
        : e))
    .filter(outlivesRound);

/*
    The actions a creature regains. Quickened hands its extra action out before stunned and slowed take
    theirs away: the other order leaves a quickened, slowed 1 creature on two actions rather than the
    three PF2e gives it. Stunned is paid off by the actions it takes.
*/
export function regainActions(char: Combatant): Combatant {
    const effects = char.effects ?? [];
    const valueOf = (slug: string) => effects.find(e => e.slug === slug)?.value ?? 0;
    const extra = effects.reduce((sum, e) => sum + (effectModules[e.slug]?.extraActions ?? 0), 0);
    const total = BASE_ACTIONS + extra;
    const stunned = valueOf("stunned");
    const lost = Math.min(Math.max(stunned, valueOf("slowed")), total);
    return {
        ...char,
        actionsRemaining: Array.from({ length: total }, (_, i) => i < total - lost),
        effects: stunned > 0
            ? effects
                .map(e => (e.slug === "stunned" ? { ...e, value: e.value - lost } : e))
                .filter(e => e.slug !== "stunned" || e.value > 0)
            : effects,
    };
}

/*
    Round-level bookkeeping: actions come back, the attack penalty and the once-per-turn riders reset,
    and the durations counted in rounds tick. The end-of-turn work belongs to endTurn, and only lands
    here for a creature the initiative order never reached (no order rolled, or a turn skipped by
    clicking straight past it).
*/
export function endRound({ combatants, round, settings = {}, rng = null }: {
    combatants: Combatant[]; round: number; settings?: Settings; rng?: RecoveryRng | null;
}): { combatants: Combatant[]; round: number; flatChecks: RecoveryCheck[] } {
    const auto = settings.autoDecrementConditions ?? true;
    const flatChecks: RecoveryCheck[] = [];

    const processChar = (char: Combatant): Combatant => {
        //Anyone the order reached already ticked on their own turn, stamped by runTurnEnd
        const owedTurnEnd = auto && char.turnEndedRound !== round;
        const workChar = owedTurnEnd ? runTurnEnd(char, round, flatChecks, rng) : char;
        const effects = auto ? tickRoundDurations(workChar.effects) : workChar.effects ?? [];
        return {
            ...regainActions(syncOffGuard({ ...workChar, effects })),
            mapAttacks: 0,
            spentRiders: [],
            //Cleared rather than left at the old round so the stamp only ever means "this round"
            turnEndedRound: null,
        };
    };

    return { combatants: combatants.map(processChar), round: (round ?? 1) + 1, flatChecks };
}

/*
    Whether a condition on charId runs out on actorId's turn, and at which end of it. Sustained shares the
    endOfNextTurn clock; live, it offers the caster a way to push it on.
*/
export function expiryOf(
    { duration }: Pick<AppliedCondition, "duration">,
    { charId, actorId, round }: { charId: string; actorId: string; round: number },
): "start" | "end" | null {
    if (duration?.type === "startOfTargetTurn") {
        return charId === actorId && (duration.appliedRound ?? round) < round ? "start" : null;
    }
    if (duration?.actorId !== actorId || duration.appliedRound === undefined || !(duration.appliedRound < round)) return null;
    if (duration.type === "startOfNextTurn") return "start";
    return duration.type === "endOfNextTurn" || duration.type === "sustained" ? "end" : null;
}

/*
    The start of a creature's turn: the conditions timed to run out on it, and the previous actor's
    per-turn ledger being cleared. Live these surface as a notification a person dismisses, which is
    why they are reported here and the caller decides whether anyone is shown them.
*/
export function startTurn({ combatants, round, actorId, previousActorId = null, settings = {} }: {
    combatants: Combatant[]; round: number; actorId: string; previousActorId?: string | null; settings?: Settings;
}): { combatants: Combatant[]; expiring: ExpiryNotice[] } {
    const auto = settings.autoDecrementConditions ?? true;
    let next = combatants;

    if (previousActorId && previousActorId !== actorId) {
        //MAP and the spent once-per-turn riders belong to the turn that just ended
        next = mapOne(next, previousActorId, c => ({ ...c, mapAttacks: 0, spentRiders: [] }));
        //Conditions belonging to the previous actor's turn go with it
        next = next.map(clearCurrentTurn);
    }

    const expiring: ExpiryNotice[] = [];
    if (auto) {
        for (const char of next) {
            for (const effect of char.effects ?? []) {
                if (!expiryOf(effect, { charId: char.id, actorId, round })) continue;
                const notice = {
                    charId: char.id, charName: char.name, charSide: char.side,
                    effectName: effect.slug, effectNumber: effect.value,
                };
                expiring.push(effect.duration?.type === "startOfTargetTurn"
                    ? { ...notice, actorName: char.name }
                    : {
                        ...notice,
                        actorName: effect.duration?.actorName,
                        sustained: effect.duration?.type === "sustained",
                        //Already over by the time the prompt appears
                        expiresNow: effect.duration?.type === "startOfNextTurn",
                    });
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
export function takeObviousAction({ combatants, actorId, instanceIds }: {
    combatants: Combatant[]; actorId: string; instanceIds?: string[];
}): { combatants: Combatant[] } {
    if (!instanceIds?.length) return { combatants };
    const spent = new Set(instanceIds);
    return {
        combatants: mapOne(combatants, actorId, c => {
            const effects = (c.effects ?? []).filter(e => !(e.source && spent.has(e.source.instanceId)));
            return effects.length === (c.effects ?? []).length ? c : syncOffGuard({ ...c, effects });
        }),
    };
}

//Spends `cost` of the actor's actions, taking them off the end the way the store does
export function spendActions({ combatants, actorId, cost }: {
    combatants: Combatant[]; actorId: string; cost: number;
}): { combatants: Combatant[] } {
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
