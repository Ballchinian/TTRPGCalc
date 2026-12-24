import { effectModules } from "../effects/effectModules/effectModules.ts";
import { applyDamageModifiers } from "../resolveActionHelper/damageModifiers.ts";
import { applyDamageToPools } from "../../utility/hpPools.ts";
import { PURPOSES, rollD20, slotOf, type DiceStream, type Purpose } from "./rng.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { AppliedCondition, DurationType, Side } from "../../types/condition.ts";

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

export const BASE_ACTIONS = 3;

const RECOVERY_DC = 15;

const byId = (combatants: Combatant[], id: string) => combatants.find(c => c.id === id) ?? null;
const mapOne = (combatants: Combatant[], id: string, fn: (c: Combatant) => Combatant) => combatants.map(c => (c.id === id ? fn(c) : c));

//Off-guard has no duration of its own: it stands while a condition that granted it does, or a player's "manual" toggle
export function syncOffGuard(char: Combatant): Combatant {
    const kept = new Set((char.effects ?? []).map(e => e.slug));
    const offGuardSources = (char.offGuardSources ?? []).filter(src => src === "manual" || kept.has(src));
    const effects = offGuardSources.length === 0
        ? (char.effects ?? []).filter(e => e.slug !== OFF_GUARD)
        : char.effects;
    return { ...char, effects, offGuardSources };
}

const isPersistent = (e: AppliedCondition) => e.slug?.startsWith("persistent ") && e.value > 0;

const typeOf = (e: AppliedCondition) => e.damageType ?? e.slug.replace("persistent ", "");

function takePersistentDamage(char: Combatant, burning: AppliedCondition[]): Combatant {
    const total = burning.reduce((sum, e) => sum + applyDamageModifiers(e.value, typeOf(e), char), 0);
    return total > 0 ? { ...char, stats: { ...char.stats, ...applyDamageToPools(char.stats, total) } } : char;
}

const rollRecoveries = (char: Combatant, burning: AppliedCondition[], rng: RecoveryRng | null): RecoveryCheck[] =>
    burning.filter(e => e.duration?.type === "flatCheck").map(e => {
        const dc = e.duration?.dc ?? RECOVERY_DC;
        const roll = rollD20(rng?.for(slotOf(char), PURPOSES.RECOVERY));
        return { charName: char.name, effectName: e.slug, amount: e.value, damageType: typeOf(e), dc, roll, recovered: roll >= dc };
    });

const stepDown = (effects: AppliedCondition[]) => effects
    .map(e => (e.duration?.type === "decrement" ? { ...e, value: e.value - 1 } : e))
    .filter(e => e.duration?.type !== "decrement" || e.value > 0);

function runTurnEnd(char: Combatant, round: number, flatChecks: RecoveryCheck[], rng: RecoveryRng | null): Combatant {
    const burning = (char.effects ?? []).filter(isPersistent);
    const hurt = takePersistentDamage(char, burning);
    const recoveries = rollRecoveries(char, burning, rng);
    flatChecks.push(...recoveries);
    const recovered = new Set(recoveries.filter(r => r.recovered).map(r => r.effectName));
    const effects = stepDown((hurt.effects ?? []).filter(e => !recovered.has(e.slug)));
    return syncOffGuard({ ...hurt, effects, turnEndedRound: round });
}

const clearCurrentTurn = (c: Combatant): Combatant => ({
    ...c,
    effects: (c.effects ?? []).filter(e => e.duration?.type !== "currentTurn"),
});

//A turn stepped back to must not tick twice, but its own conditions are always cleared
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

const OUTLIVES_ROUND = new Set<DurationType | undefined>([
    "decrement", "endOfNextTurn", "startOfNextTurn", "sustained", "startOfTargetTurn", "manual", "flatCheck",
]);

const outlivesRound = (e: AppliedCondition) => {
    if (e.slug === OFF_GUARD && !e.duration) return true;
    return e.duration?.type === "rounds" ? (e.duration.remaining ?? 0) > 0 : OUTLIVES_ROUND.has(e.duration?.type);
};

type IsDue = (e: AppliedCondition) => boolean;

export const tickRoundDurations = (effects: AppliedCondition[] | undefined, isDue: IsDue = () => true) => (effects ?? [])
    .map((e): AppliedCondition => (e.duration?.type === "rounds" && isDue(e)
        ? { ...e, duration: { ...e.duration, remaining: (e.duration.remaining ?? 1) - 1 } }
        : e))
    .filter(outlivesRound);

//PF2e: quickened grants its action before slowed and stunned take theirs, and stunned is paid off by the actions it takes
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

//PF2e: a duration in rounds counts down as the turn of whoever applied it begins
export const countedBy = (e: AppliedCondition) => e.source?.appliedBy?.id ?? e.duration?.actorId;

export const tickCounted = (char: Combatant, isDue: IsDue): Combatant => syncOffGuard({
    ...char,
    effects: (char.effects ?? []).flatMap(e => (e.duration?.type === "rounds" && isDue(e) ? tickRoundDurations([e]) : [e])),
});

//A turn returned to in the same round has already begun, so nothing is regained or counted again
export function beginTurn({ combatants, round, actorId, settings = {} }: {
    combatants: Combatant[]; round: number; actorId: string; settings?: Settings;
}): Combatant[] {
    const actor = byId(combatants, actorId);
    if (!actor || actor.turnStartedRound === round) return combatants;
    const isDue: IsDue = e => countedBy(e) === actorId && e.source?.appliedRound !== round;
    const auto = settings.autoDecrementConditions ?? true;
    const counted = auto ? combatants.map(c => tickCounted(c, isDue)) : combatants;
    return mapOne(counted, actorId, c => ({ ...regainActions(c), turnStartedRound: round }));
}

export function endRound({ combatants, round, settings = {}, rng = null }: {
    combatants: Combatant[]; round: number; settings?: Settings; rng?: RecoveryRng | null;
}): { combatants: Combatant[]; round: number; flatChecks: RecoveryCheck[] } {
    const auto = settings.autoDecrementConditions ?? true;
    const flatChecks: RecoveryCheck[] = [];

    const isDue: IsDue = e => {
        const counter = combatants.find(c => c.id === countedBy(e));
        return !counter || (counter.turnStartedRound !== round && e.source?.appliedRound !== round);
    };

    const processChar = (char: Combatant): Combatant => {
        //Only a creature the initiative order never reached is still owed its end of turn
        const owedTurnEnd = auto && char.turnEndedRound !== round;
        const workChar = owedTurnEnd ? runTurnEnd(char, round, flatChecks, rng) : char;
        const effects = auto ? tickRoundDurations(workChar.effects, isDue) : workChar.effects ?? [];
        const ended = syncOffGuard({ ...workChar, effects });
        return {
            ...ended,
            //What the card shows until the creature's own turn begins, which is when stunned is paid off
            actionsRemaining: regainActions(ended).actionsRemaining,
            mapAttacks: 0,
            spentRiders: [],
            turnEndedRound: null,
        };
    };

    return { combatants: combatants.map(processChar), round: (round ?? 1) + 1, flatChecks };
}

//Whether a condition on charId runs out on actorId's turn, and at which end of it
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

function expiryNotice(char: Combatant, effect: AppliedCondition): ExpiryNotice {
    const { type, actorName } = effect.duration ?? {};
    const notice = {
        charId: char.id, charName: char.name, charSide: char.side,
        effectName: effect.slug, effectNumber: effect.value,
    };
    if (type === "startOfTargetTurn") return { ...notice, actorName: char.name };
    return { ...notice, actorName, sustained: type === "sustained", expiresNow: type === "startOfNextTurn" };
}

export function startTurn({ combatants, round, actorId, previousActorId = null, settings = {} }: {
    combatants: Combatant[]; round: number; actorId: string; previousActorId?: string | null; settings?: Settings;
}): { combatants: Combatant[]; expiring: ExpiryNotice[] } {
    const auto = settings.autoDecrementConditions ?? true;
    let next = combatants;

    if (previousActorId && previousActorId !== actorId) {
        next = mapOne(next, previousActorId, c => ({ ...c, mapAttacks: 0, spentRiders: [] }));
        next = next.map(clearCurrentTurn);
    }

    const expiring = auto
        ? next.flatMap(char => (char.effects ?? [])
            .filter(effect => expiryOf(effect, { charId: char.id, actorId, round }))
            .map(effect => expiryNotice(char, effect)))
        : [];

    return { combatants: next, expiring };
}

//`instanceIds` are the conditions held before the action, so an action that applies one does not also end it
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
