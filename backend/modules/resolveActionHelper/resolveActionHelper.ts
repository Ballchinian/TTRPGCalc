import applyStatChanges, { type Bonuses } from "./statResolution.ts";
import { PATHFINDER_RULES } from "../../data/houseRules.ts";
import { ignoredPenalty } from "./attackRules.ts";
import { applyEntry, type Board } from "./applyEntry.ts";
import { formatAction } from "./formatAction.ts";
import { logFormatter } from "./logFormatter.ts";
import { pendingOutcomesFor, withResistedOutcomes } from "./outcomePreviews.ts";
import { rollOutcomes } from "./rollOutcomes.ts";
import { spendOnStrike } from "./spentByStrike.ts";
import { withoutDerivedConditions, withUnseenOffGuard } from "./unseenOffGuard.ts";
import { getStat } from "../../utility/statAccess.ts";
import { resolveCastRank } from "../actions/heightening.ts";
import { PURPOSES, slotOf } from "../encounter/rng.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { Provenance } from "../../types/condition.ts";
import type { ActionEntry, DiceMode, ResolvableAction, ResolveOptions } from "../../types/resolution.ts";

const preparedOf = ({ actionData }: ResolvableAction) => (typeof actionData === "object" ? actionData : null);

function provenanceFor(actor: Combatant, casterDC: number | undefined, action: ResolvableAction, options: ResolveOptions): Provenance {
    const prepared = preparedOf(action);
    const spell = prepared?.category === "spell" ? prepared : null;
    return {
        actor,
        newId: options.newId ?? null,
        round: options.round ?? null,
        actionName: options.actionName ?? null,
        castRank: spell ? resolveCastRank(spell, action.castRank, actor.level) : null,
        casterDC: spell ? casterDC ?? null : null,
    };
}

function exactDamageIn(entries: ActionEntry[]): Record<string, number> {
    const byTarget: Record<string, number> = {};
    for (const { id, effects } of entries) {
        const exact = effects.reduce((sum, e) => sum + (e.type === "damage" ? e._rawDamageExact ?? 0 : 0), 0);
        if (exact) byTarget[id] = (byTarget[id] ?? 0) + exact;
    }
    return byTarget;
}

//`options.lite` leaves out the log and the roll outcomes, which a comparison of two actions never reads
export const resolveActionHelper = (
    activeActor: Combatant, targetCharacters: Combatant[], action: ResolvableAction, diceMode: DiceMode,
    offensiveBonuses: Bonuses, defensiveBonuses: Record<string, Bonuses>, options: ResolveOptions = {},
) => {
    const soleOpponentId = targetCharacters.length === 1 ? targetCharacters[0]?.id : null;
    const actor = applyStatChanges(offensiveBonuses, activeActor, soleOpponentId);
    const ignored = ignoredPenalty(options.houseRules ?? PATHFINDER_RULES);
    const targets = targetCharacters.map(target => applyStatChanges(
        defensiveBonuses[target.sourceID] || {}, withUnseenOffGuard(target, activeActor, options.newId ?? null), activeActor.id, ignored,
    ));

    const { entries, newMapAttacks } = formatAction(diceMode, actor, targets, action, options);
    const board: Board = {
        actor: newMapAttacks === null ? actor : { ...actor, mapAttacks: newMapAttacks },
        targets: Object.fromEntries(targets.map(c => [c.id, c])),
    };
    const rng = options.rng ? options.rng.for(slotOf(activeActor), PURPOSES.DAMAGE).next : Math.random;
    const provenance = provenanceFor(activeActor, getStat(actor.stats, "dc"), action, options);
    for (const entry of entries) applyEntry(entry, board, { diceMode, rng }, provenance);
    spendOnStrike(board, preparedOf(action), entries);

    return {
        updatedActiveActor: board.actor,
        updatedTargetCharacters: targets.map(c => withoutDerivedConditions(board.targets[c.id] ?? c)),
        log: options.lite ? null : logFormatter(entries.map(entry => withResistedOutcomes(entry, board.targets[entry.id])), diceMode),
        pendingOutcomes: pendingOutcomesFor(entries, targets),
        actionStats: options.lite ? null : rollOutcomes(entries),
        exactDamageByTarget: exactDamageIn(entries),
    };
};
