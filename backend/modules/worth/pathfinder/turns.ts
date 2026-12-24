import {
    countedBy, endTurn, expiryOf, regainActions, spendActions, syncOffGuard, takeObviousAction, tickCounted,
} from "../../encounter/turn.ts";
import { manageOffGuard } from "../../encounter/commit.ts";
import { actionsLeft } from "../../encounter/legality.ts";
import { applyDamageModifiers } from "../../resolveActionHelper/damageModifiers.ts";
import { effectModules } from "../../effects/effectModules/effectModules.ts";
import { chanceToPass } from "./findOutcome.ts";
import type { Combatant } from "../../../types/combatant.ts";
import type { AppliedCondition } from "../../../types/condition.ts";
import type { ActionOutcome } from "../outcomes.ts";
import type { LedgerEntry } from "../timeline.ts";

interface Turn {
    combatants: Combatant[];
    actorId: string;
    round: number;
}

const RECOVERY_DC = 15;

//burn averages recovery itself, so the engine's own recovery roll must never succeed
const NEVER_RECOVERS = { for: () => ({ d20: () => 1 }) };

const change = (combatants: Combatant[], id: string, fn: (c: Combatant) => Combatant) => combatants.map(c => (c.id === id ? fn(c) : c));
const keepEffects = (char: Combatant, keep: (e: AppliedCondition) => boolean) => syncOffGuard({ ...char, effects: (char.effects ?? []).filter(keep) });

export const cannotAttack = (char: Combatant) => (char.effects ?? []).some(e => effectModules[e.slug]?.cannotAttack);

export const startFight = (combatants: Combatant[], foesOffGuard: boolean) => combatants.map(c => {
    const fresh = { ...c, turnEndedRound: null };
    return foesOffGuard && c.side === "foe" ? manageOffGuard(fresh, "manual", "add") : fresh;
});

function standUp(char: Combatant): Combatant {
    if (!(char.effects ?? []).some(e => e.slug === "prone") || cannotAttack(char) || actionsLeft(char) === 0) return char;
    const standing = keepEffects(char, e => e.slug !== "prone");
    return spendActions({ combatants: [standing], actorId: char.id, cost: 1 }).combatants[0] ?? standing;
}

export function beginTurn(
    { combatants, actorId, round, turn, order }: Turn & { turn: number; order: string[] },
): Combatant[] {
    const isOwner = (id: string | undefined) => id === actorId || (actorId === order[0] && !(id && order.includes(id)));
    const running = combatants.map(c => {
        const kept = keepEffects(c, e => expiryOf(e, { charId: c.id, actorId, round }) !== "start");
        return turn > 1 ? tickCounted(kept, e => isOwner(countedBy(e))) : kept;
    });
    return change(running, actorId, c => {
        const ready = { ...regainActions(c), mapAttacks: 0, spentRiders: [] };
        //The hero's first turn is the choice being compared, so none of it is spent standing up
        return turn === 1 && actorId === order[0] ? ready : standUp(ready);
    });
}

const obviousInstances = (char: Combatant): string[] =>
    (char.effects ?? []).flatMap(e => (e.endsOnObviousAction && e.source?.instanceId ? [e.source.instanceId] : []));

//`actor` is the creature as it was before the action, whose conditions the action can end
export function takeAction(combatants: Combatant[], actor: Combatant, outcome: ActionOutcome): Combatant[] {
    const spent = spendActions({ combatants, actorId: actor.id, cost: outcome.cost }).combatants;
    const { combatants: seen } = takeObviousAction({ combatants: spent, actorId: actor.id, instanceIds: obviousInstances(actor) });
    const actorDone = change(seen, actor.id, c => ({
        ...keepEffects(c, e => !outcome.consumesOnActor.includes(e.slug)),
        mapAttacks: outcome.mapAttacks,
    }));
    return outcome.consumesOnTargets.reduce(
        (all, { targetId, slug }) => change(all, targetId, c => ({ ...c, effects: c.effects.filter(e => e.slug !== slug) })),
        actorDone,
    );
}

function burn(char: Combatant, ledger: LedgerEntry[]): Combatant {
    const effects = (char.effects ?? []).map(e => {
        if (!e.slug.startsWith("persistent ") || !(e.value > 0)) return e;
        const type = e.damageType ?? e.slug.replace("persistent ", "");
        const stillBurning = e.stillBurning ?? 1;
        ledger.push({ on: char.id, amount: stillBurning * applyDamageModifiers(e.value, type, char) });
        const recovery = e.duration?.type === "flatCheck" ? chanceToPass(e.duration.dc ?? RECOVERY_DC) : 0;
        return { ...e, stillBurning: stillBurning * (1 - recovery) };
    });
    return { ...char, effects };
}

export function finishTurn({ combatants, actorId, round, ledger }: Turn & { ledger: LedgerEntry[] }): Combatant[] {
    const burned = change(combatants, actorId, c => burn(c, ledger));
    const expired = burned.map(c => keepEffects(c, e => expiryOf(e, { charId: c.id, actorId, round }) !== "end"));
    return endTurn({ combatants: expired, round, actorId, rng: NEVER_RECOVERS }).combatants;
}

export const finishRound = (combatants: Combatant[]) =>
    combatants.map(c => keepEffects(c, e => e.duration?.type !== "endOfRound"));
