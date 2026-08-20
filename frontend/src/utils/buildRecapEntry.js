//Off-guard as it was recorded when it was the only hypothesis the engine modelled
const LEGACY_OFF_GUARD = { key: "offGuard", label: "if off-guard" };

//Builds a single recap entry from a pre-action snapshot, the updated targets, and backend stats.
//Called after every resolved turn to feed into recapStore.
//actionStats is keyed by targetId: { [id]: { conditionImpacts, counterfactualImpacts, rollOutcome } }

//augmentsByTarget: optional { [id]: [{ label, source, damage }] } self-buff Strike augments computed
//on commit in choose mode (luck/avg get them from actionStats[id].actorAugmentImpacts instead).
//capOverkill: when true, the damage counted for a target is capped at its remaining HP, so a killing
//or post-death hit only counts the HP it could actually remove (matters in ignoreHP/theoretical modes
//where HP goes negative; in normal mode HP already floors at 0 so the cap is a no-op).
//actor: { id, name, side } of whoever took the action. The id is what later readings attribute on;
//the name is display only and a rename must never move damage between sides.
export function buildRecapEntry(actor, actionName, actorEffects, targetsBefore, updatedTargets, actionStats = {}, chosenOutcomes = {}, augmentsByTarget = {}, capOverkill = false) {
    //Track which conditions were newly applied this action for the action recap.
    //The source stamp rides along so a condition that never modified a roll still has its origin
    //recorded - the recap needs it to trace back from "what did that Fear do" to who cast it.
    const conditionsApplied = updatedTargets.flatMap(updated => {
        const before = targetsBefore.find(t => t.id === updated.id);
        const beforeKeys = new Set((before?.effects ?? []).map(e => `${e.slug}:${e.value ?? 0}`));
        return (updated.effects ?? [])
            .filter(e => !beforeKeys.has(`${e.slug}:${e.value ?? 0}`))
            .map(e => ({
                targetName: updated.name,
                conditionName: e.slug,
                level: e.value ?? 1,
                instanceId: e.source?.instanceId ?? null,
                appliedBy: e.source?.appliedBy ?? null,
                appliedRound: e.source?.appliedRound ?? null,
                appliedByAction: e.source?.appliedByAction ?? null,
                origin: e.source?.origin ?? null,
            }));
    });

    const targets = updatedTargets.map(updated => {
        const before = targetsBefore.find(t => t.id === updated.id);
        const prevHealth = before?.stats?.currentHealth ?? 0;
        const newHealth = updated.stats?.currentHealth ?? 0;
        const stats = actionStats[updated.id] ?? {};
        const rollOutcome = stats.rollOutcome ?? {};

        //chosenOutcomes and rollOutcome.outcomeKey are both in roller's POV (target's POV for saves)
        //Labels in OUTCOME_LABELS match roller's POV directly - no flip needed
        const chosenKey = chosenOutcomes[updated.id];
        const displayOutcomeKey = chosenKey ?? rollOutcome.outcomeKey;

        const rawDamageTaken = Math.max(0, prevHealth - newHealth);
        //Cap counted damage at the remaining HP when the setting is on (overkill is "wasted")
        const damageTaken = capOverkill ? Math.min(rawDamageTaken, Math.max(0, prevHealth)) : rawDamageTaken;
        const healingReceived = Math.max(0, newHealth - prevHealth);
        const wasKilled = prevHealth > 0 && newHealth <= 0 && damageTaken > 0;

        //luckDelta: how far above/below expected this roll landed (luck mode only).
        //Use the UNCAPPED rolled amount (rawDamage/rawHealing) so overkill/over-heal isn't misread
        //as "unlucky" - capped HP change would understate a high roll that was partly wasted.
        const maxHealth = updated.stats?.maxHealth ?? Infinity;
        const rolledDamage = stats.rawDamage ?? damageTaken;
        const rolledHealing = stats.rawHealing ?? healingReceived;
        //A hit on an already-dead target (or a heal on a full-HP target) does nothing real, so it
        //carries no luck. damageTaken>0 in ignoreHP mode (theoretical), so theorycrafting still counts.
        const wastedOnDead = prevHealth <= 0 && damageTaken === 0;
        const wastedOnFull = prevHealth >= maxHealth && healingReceived === 0;
        const luckDelta = (rollOutcome.avgDamage !== undefined && !wastedOnDead) ? rolledDamage - rollOutcome.avgDamage : null;
        const healingLuckDelta = (rollOutcome.avgHealing !== undefined && !wastedOnFull) ? rolledHealing - rollOutcome.avgHealing : null;

        return {
            name: updated.name,
            damageTaken,
            healingReceived,
            wasKilled,
            conditionImpacts: stats.conditionImpacts ?? [],
            counterfactualImpacts: stats.counterfactualImpacts ?? [],
            perConditionImpacts: stats.perConditionImpacts ?? [],
            augmentImpacts: augmentsByTarget[updated.id] ?? stats.actorAugmentImpacts ?? [],
            outcomeKey: displayOutcomeKey,
            diceResult: rollOutcome.diceResult,
            avgOutcomeKey: rollOutcome.avgOutcomeKey,
            thresholds: rollOutcome.thresholds ?? null,
            offGuardBenefit: rollOutcome.offGuardBenefit ?? 0,
            mapPenalty: rollOutcome.mapPenalty ?? 0,
            diceTooltip: rollOutcome.diceTooltip ?? stats.diceTooltip ?? null,
            healingTooltip: rollOutcome.healingTooltip ?? stats.healingTooltip ?? null,
            dmgModifierInfo: stats.dmgModifierInfo ?? [],
            /*
                Damage that never reached HP, split by what stopped it. `debuffs` is the negative half
                of the per-condition impacts: damage the attacker lost to conditions working against
                them, which is real prevention even though no defence absorbed it.
            */
            damagePrevented: {
                resistance: stats.damagePrevented?.resistance ?? 0,
                immunity: stats.damagePrevented?.immunity ?? 0,
                tempHP: stats.damagePrevented?.tempHP ?? 0,
                debuffs: (stats.perConditionImpacts ?? [])
                    .filter(i => i.damageGain < 0)
                    .reduce((sum, i) => sum + -i.damageGain, 0),
            },
            //Extra damage the target's own weaknesses handed the attacker
            damageAddedByWeakness: stats.damagePrevented?.weakness ?? 0,
            luckDelta,
            healingLuckDelta,
        };
    });

    return { ...entryBase(actor, actionName, actorEffects, targets), conditionsApplied };
}

/*
    Everything an entry says about its targets as a whole, derived from the targets themselves.
    Exported because the recap filter narrows an entry to one target and has to restate the totals:
    deriving them in both places is how a filtered view ends up quoting the unfiltered damage.
*/
export function aggregateTargets(targets = []) {
    const hasLuckDelta = targets.some(t => t.luckDelta !== null);
    const totalLuckDelta = hasLuckDelta ? targets.reduce((sum, t) => sum + (t.luckDelta ?? 0), 0) : null;

    /*
        Every hypothesis costed against this action, keyed by which one it was, so a reading can pick
        between them. They are alternatives rather than parts of a whole: two of them describe the
        same rolls under different debuffs, so adding them together counts the same rolls twice.
    */
    const counterfactualTotals = {};
    targets.forEach(t => {
        targetCounterfactuals(t).forEach(imp => {
            const key = imp.key ?? LEGACY_OFF_GUARD.key;
            if (!counterfactualTotals[key]) counterfactualTotals[key] = { key, label: imp.label ?? key, damageGain: 0 };
            counterfactualTotals[key].damageGain += imp.damageGain ?? 0;
        });
    });

    //Off-guard's own line, kept named: the compare table and the source chart both quote it directly
    const offGuardGainSum = counterfactualTotals[LEGACY_OFF_GUARD.key]?.damageGain ?? 0;
    const totalOffGuardGain = offGuardGainSum > 0 ? offGuardGainSum : null;

    //Aggregate per-condition impacts by condition name for session-level breakdown display
    const conditionBreakdown = {};
    targets.forEach(t => {
        (t.perConditionImpacts ?? []).forEach(({ conditionName, damageGain }) => {
            conditionBreakdown[conditionName] = (conditionBreakdown[conditionName] ?? 0) + damageGain;
        });
    });

    /*
        The same aggregation keyed by condition instance instead of name, so two applications of the
        same condition stay separable and each carries who applied it. conditionBreakdown above is
        kept alongside it: the round and session displays read by name, and so does the saved-battle
        comparison. An instance with no id (applied before provenance existed, or by hand) falls back
        to its name so a legacy recap still totals correctly rather than dropping rows.
    */
    const conditionInstances = {};
    targets.forEach(t => {
        (t.perConditionImpacts ?? []).forEach(imp => {
            const key = imp.instanceId ?? `unattributed:${imp.conditionName}`;
            if (!conditionInstances[key]) {
                conditionInstances[key] = {
                    conditionName: imp.conditionName,
                    appliedBy: imp.appliedBy ?? null,
                    appliedRound: imp.appliedRound ?? null,
                    appliedByAction: imp.appliedByAction ?? null,
                    origin: imp.origin ?? null,
                    onName: imp.onName ?? null,
                    damageGain: 0,
                };
            }
            conditionInstances[key].damageGain += imp.damageGain;
        });
    });

    //Action-level rollup of what the targets' defences and the actor's debuffs kept off the board
    const totalDamagePrevented = targets.reduce((acc, t) => {
        Object.keys(acc).forEach(k => { acc[k] += t.damagePrevented?.[k] ?? 0; });
        return acc;
    }, { resistance: 0, immunity: 0, tempHP: 0, debuffs: 0 });

    return {
        totalDamage: targets.reduce((sum, t) => sum + (t.damageTaken ?? 0), 0),
        totalDamagePrevented,
        totalDamageAddedByWeakness: targets.reduce((sum, t) => sum + (t.damageAddedByWeakness ?? 0), 0),
        totalLuckDelta,
        totalOffGuardGain,
        counterfactualTotals,
        conditionBreakdown,
        conditionInstances,
    };
}


/*
    Counterfactual rows for one recap target, reading a recap written before the hypothesis list
    existed as the one hypothesis it did record. Lives here rather than in the recap components so
    the live recap, the saved-battle migration and the charts all read the same shape.
*/
export function targetCounterfactuals(target = {}) {
    if (target.counterfactualImpacts) return target.counterfactualImpacts;
    return (target.offGuardImpacts ?? []).map(imp => ({ ...imp, ...LEGACY_OFF_GUARD }));
}

//The same fallback at entry level, for a recap that predates counterfactualTotals
export function entryCounterfactualTotals(entry = {}) {
    if (entry.counterfactualTotals) return entry.counterfactualTotals;
    if (!entry.totalOffGuardGain) return {};
    return { [LEGACY_OFF_GUARD.key]: { ...LEGACY_OFF_GUARD, damageGain: entry.totalOffGuardGain } };
}

function entryBase(actor, actionName, actorEffects, targets) {
    return {
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? null,
        actorSide: actor?.side ?? null,
        actionName,
        actorEffects,
        targets,
        ...aggregateTargets(targets),
        critSpecImpacts: [], //filled in later by crit spec prompts (see critSpecPrompts.js)
    };
}
