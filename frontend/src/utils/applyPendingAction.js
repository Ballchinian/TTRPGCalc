import { useBattleStore } from '../store/battleStore';
import { useRecapStore } from '../store/recapStore';
import { useRewindStore } from '../store/rewindStore';
import { useGameDataStore } from '../store/gameDataStore';
import { manageOffGuardFrontend } from '../components/utility/manageOffGuard';
import { buildRecapEntry } from './buildRecapEntry';
import { isCoveredByHigher, supersededBy } from '../data/conditionHierarchy';
import { queueCritSpecPrompts } from './critSpecPrompts';
import { applyDamageToPools } from './hpPools';
import { buildConditionSource, resolveConditionSource } from './conditionSource';

//Provenance stamp for conditions applied on this side of the wire (choose mode resolves locally)
function provenanceFrom(recapContext) {
    if (!recapContext) return {};
    return {
        actor: { id: recapContext.actorId, name: recapContext.actorName, side: recapContext.actorSide },
        round: recapContext.round ?? null,
        actionName: recapContext.actionName ?? null,
    };
}

//Durations that run out on the applier's turn, so they need to know whose turn that is
const ACTOR_CLOCK_DURATIONS = new Set(["endOfNextTurn", "startOfNextTurn", "sustained"]);

//Stamps round/actor context onto turn-relative durations the backend can't fill in
function hydrateDuration(duration, recapContext) {
    //The actor-clock ones track the applying actor; startOfTargetTurn only needs the round it was applied
    if (ACTOR_CLOCK_DURATIONS.has(duration?.type) && !duration.actorId) {
        return recapContext
            ? { type: duration.type, actorId: recapContext.actorId, actorName: recapContext.actorName, appliedRound: recapContext.round }
            : duration;
    }
    if (duration?.type === "startOfTargetTurn" && duration.appliedRound == null) {
        return recapContext ? { type: "startOfTargetTurn", appliedRound: recapContext.round } : duration;
    }
    return duration ?? { type: "manual" };
}

//Hydrates every turn-relative duration in an effects array
function hydrateEffects(effects, recapContext) {
    return effects.map(e => e.duration ? { ...e, duration: hydrateDuration(e.duration, recapContext) } : e);
}

//The outcomes that count as landing a Strike, mirroring the resolver's own list
const HIT_OUTCOMES = new Set(["success", "criticalSuccess"]);

/*
    Once-per-turn riders (the ranger's precision edge) are retired by the Strike that lands. Luck
    and avg resolve an outcome server-side and come back with spentRiders already set; choose picks
    its outcome here, so a committed hit retires them on this side instead.
*/
function spendRidersOnHit(effects, applyKey, recapContext) {
    if (!HIT_OUTCOMES.has(applyKey)) return;
    const spent = [...new Set((effects ?? []).map(e => e._spends).filter(Boolean))];
    if (spent.length === 0) return;
    const { updateCharacterInList } = useBattleStore.getState();
    updateCharacterInList(recapContext.actorSide, recapContext.actorId, c => ({
        ...c, spentRiders: [...new Set([...(c.spentRiders ?? []), ...spent])],
    }));
}

//Spends a deferred resource (e.g. panache via a Finisher) on commit by removing it from the actor.
//Deferring to commit means cancelling a choose-mode outcome pick never wastes the resource.
function applyConsumeOnCommit(consume) {
    if (!consume?.slug) return;
    const { updateCharacterInList } = useBattleStore.getState();
    updateCharacterInList(consume.side, consume.id, c => ({
        ...c, effects: (c.effects ?? []).filter(e => e.slug !== consume.slug),
    }));
}

//Applies the current pendingAction to characters and recap.
//applyKey: outcome key string for choose mode, null for auto modes (luck/avg)
//targetId: specific target to resolve in choose mode, each target picks independently
export function applyPendingAction(applyKey = null, targetId = null) {
    const { pendingAction, updateCharacterInList, clearPendingAction, setPendingAction, log, setLog, settings } = useBattleStore.getState();
    const { addEntry } = useRecapStore.getState();
    const capOverkill = settings?.capOverkill ?? false;

    if (!pendingAction) return;

    const { mode, recapContext } = pendingAction;
    const captureRewindPoint = () =>
        useRewindStore.getState().capture(`${recapContext.actorName}: ${recapContext.actionName}`);

    if (mode === "auto") {
        captureRewindPoint();

        //Luck/avg: backend already resolved everything, apply updated targets directly
        //Also hydrate endOfNextTurn conditions, backend doesn't know actorId or round
        const { offGuardActions } = useGameDataStore.getState();
        pendingAction.updatedTargets.forEach(updated => {
            updateCharacterInList(updated.side, updated.id, c => {
                let merged = {
                    ...c,
                    ...updated,
                    stats: pendingAction.ignoreHP
                        ? { ...updated.stats, currentHealth: c.stats.currentHealth }
                        : updated.stats,
                    actionsRemaining: c.actionsRemaining,
                };
                merged.effects = hydrateEffects(merged.effects || [], recapContext);
                //Sync off-guard for conditions added or removed by the backend result
                const prevNames = new Set((c.effects || []).map(e => e.slug));
                const newNames = new Set(merged.effects.map(e => e.slug));
                offGuardActions.forEach(condName => {
                    const was = prevNames.has(condName);
                    const is  = newNames.has(condName);
                    if (!was && is)  merged = manageOffGuardFrontend(merged, condName, "add");
                    if (was  && !is) merged = manageOffGuardFrontend(merged, condName, "remove");
                });
                return merged;
            });
        });

        //When ignoreHP=true, backend HP is capped by floor/ceiling but we want uncapped totals in the recap.
        //Let theoreticalHP go below 0 or above maxHealth - buildRecapEntry's Math.max(0, ...) handles display clamping.
        const recapTargets = pendingAction.ignoreHP
            ? pendingAction.updatedTargets.map(updated => {
                const before = recapContext.targetsBefore.find(t => t.id === updated.id);
                const stats = (recapContext.actionStats ?? {})[updated.id] ?? {};
                if (!before || (stats.rawDamage === undefined && stats.rawHealing === undefined)) return updated;
                const theoreticalHP = before.stats.currentHealth - (stats.rawDamage ?? 0) + (stats.rawHealing ?? 0);
                return { ...updated, stats: { ...updated.stats, currentHealth: theoreticalHP } };
            })
            : pendingAction.updatedTargets;

        const entry = buildRecapEntry(
            { id: recapContext.actorId, name: recapContext.actorName, side: recapContext.actorSide },
            recapContext.actionName,
            recapContext.actorEffects,
            recapContext.targetsBefore,
            recapTargets,
            recapContext.actionStats ?? {},
            {},
            {},
            capOverkill,
        );
        addEntry(recapContext.round, { ...entry, actionId: recapContext.actionId ?? null, diceMode: recapContext.diceMode ?? null });
        applyConsumeOnCommit(pendingAction.consume);
        clearPendingAction();

    } else {
        //Choose mode: apply pre-resolved effects for the chosen outcome to a specific target
        const target = pendingAction.perTarget.find(t => t.id === targetId);
        if (!target) return;

        const effects = target.resolvedOutcomes?.[applyKey];
        if (!effects) {
            console.warn("applyPendingAction: unknown applyKey", applyKey);
            return;
        }

        //Rewind point for the whole action, taken on the first target to commit rather than the last:
        //choose mode resolves one target at a time, and stepping back has to undo all of them.
        if (Object.keys(pendingAction.chosenOutcomes ?? {}).length === 0) captureRewindPoint();

        //Self-buff Strike augments (Finisher/Precise Strike, etc.) for this chosen outcome, so the recap
        //can attribute the bonus damage. Tagged _augment by the backend strike-rider injectors.
        const augImpacts = effects
            .filter(e => e.type === "damage" && e._augment && (e.resolvedValue ?? 0) > 0)
            .map(e => ({ label: e._augment.label, source: e._augment.source, damage: Math.round(e.resolvedValue) }));
        const updatedChosenAugments = { ...(pendingAction.chosenAugments ?? {}), [targetId]: augImpacts };

        //When ignoreHP is on, HP won't change in the store, but we still want the recap to show damage.
        //Compute what HP would be and carry it forward in theoreticalHPs so buildRecapEntry can use it.
        let theoreticalHPs = pendingAction.theoreticalHPs ?? {};
        if (pendingAction.ignoreHP) {
            const { parties: currentParties } = useBattleStore.getState();
            const charList = target.side === "hero" ? currentParties.heroes : currentParties.foes;
            const char = charList.find(c => c.id === targetId);
            if (char) {
                theoreticalHPs = { ...theoreticalHPs, [targetId]: computeTheoreticalHP(char, effects) };
            }
        }

        /*
            An outcome can name the actor rather than the target (Feint's critical failure, a Trip
            that puts the tripper on the floor), so the two are split and each side is resolved
            against the other: a one-sided condition needs to know who it faces.
        */
        const onActor = effects.filter(e => e.target === "activeActor");
        const onTarget = effects.filter(e => e.target !== "activeActor");
        updateCharacterInList(target.side, target.id, c => applyEffectsToChar(c, onTarget, recapContext, pendingAction.ignoreHP, recapContext.actorId));
        if (onActor.length > 0) {
            updateCharacterInList(recapContext.actorSide, recapContext.actorId, c =>
                applyEffectsToChar(c, onActor, recapContext, pendingAction.ignoreHP, target.id));
        }
        spendRidersOnHit(effects, applyKey, recapContext);

        //Update that target's log line to show the chosen outcome
        const updatedLines = (log.lines || []).map(line => {
            if (!line.isChoosePending || line.targetId !== targetId) return line;
            const chosen = line.outcomes?.find(o => o.applyKey === applyKey);
            const resolvedLabel = chosen?.label ?? applyKey;
            const resolvedPrefix = `(${resolvedLabel}). `;
            const resolvedParts = chosen?.summaryParts;
            return {
                ...line,
                isChoosePending: false,
                body: `${resolvedPrefix}${chosen?.summary ?? "-"}`,
                ...(resolvedParts?.length > 0 && { bodyParts: [{ type: "text", text: resolvedPrefix }, ...resolvedParts] }),
            };
        });
        setLog({ ...log, lines: updatedLines });

        const remaining = pendingAction.perTarget.filter(t => t.id !== targetId);
        const updatedChosenOutcomes = { ...pendingAction.chosenOutcomes, [targetId]: applyKey };

        if (remaining.length > 0) {
            //Other targets still need choices, keep pendingAction alive with remaining list + accumulated theoreticalHPs
            setPendingAction({ ...pendingAction, perTarget: remaining, chosenOutcomes: updatedChosenOutcomes, chosenAugments: updatedChosenAugments, theoreticalHPs });
            return;
        }

        //All targets resolved, read updated states from store and build recap
        const { parties } = useBattleStore.getState();
        const updatedTargets = recapContext.targetsBefore.map(snap => {
            if (snap.side !== "hero" && snap.side !== "foe") {
                console.warn("applyPendingAction: unknown side", snap.side, snap.id);
                return snap;
            }
            const list = snap.side === "hero" ? parties.heroes : parties.foes;
            let found = list.find(c => c.id === snap.id);
            if (!found) {
                console.warn("applyPendingAction: target not found after resolution", snap.id);
                return snap;
            }
            //When ignoreHP is on, substitute theoretical HP so recap shows meaningful damage instead of 0
            if (pendingAction.ignoreHP && theoreticalHPs[snap.id] !== undefined) {
                found = { ...found, stats: { ...found.stats, currentHealth: theoreticalHPs[snap.id] } };
            }
            return found;
        });

        const entry = buildRecapEntry(
            { id: recapContext.actorId, name: recapContext.actorName, side: recapContext.actorSide },
            recapContext.actionName,
            recapContext.actorEffects,
            recapContext.targetsBefore,
            updatedTargets,
            recapContext.actionStats ?? {},
            updatedChosenOutcomes,
            updatedChosenAugments,
            capOverkill,
        );
        addEntry(recapContext.round, { ...entry, actionId: recapContext.actionId ?? null, diceMode: recapContext.diceMode ?? null });
        applyConsumeOnCommit(pendingAction.consume);
        clearPendingAction();

        //Queue crit spec prompts (saves, axe adjacent damage) for targets the user marked criticalSuccess
        if (pendingAction.critSpecGroup) {
            const crittedIds = Object.entries(updatedChosenOutcomes)
                .filter(([, key]) => key === "criticalSuccess")
                .map(([id]) => id);
            const { parties } = useBattleStore.getState();
            const actor = [...parties.heroes, ...parties.foes].find(c => c.id === recapContext.actorId) ?? null;
            queueCritSpecPrompts({
                group: pendingAction.critSpecGroup,
                crittedIds,
                diceMode: "choose",
                actor,
                weaponDice: pendingAction.critSpecWeaponDice,
                recapContext,
            });
        }
    }
}

//Returns what HP a character would have after applying effects, without writing to the store.
//Intentionally uncapped: let HP go negative (overkill) or above max (overheal) so
//buildRecapEntry's Math.max(0, prevHP - newHP) sees the full damage, not just remaining HP.
function computeTheoreticalHP(char, effects) {
    let hp = char.stats.currentHealth;
    effects.forEach(effect => {
        if (effect.type === "damage" && effect.resolvedValue !== undefined) {
            hp -= effect.resolvedValue;
        } else if (effect.type === "healing" && effect.resolvedValue !== undefined) {
            hp += effect.resolvedValue;
        }
    });
    return hp;
}

//Fields an action pins to the condition it applies, mirroring the resolver's own list
const CONDITION_PASSTHROUGH = ["consumedByIncomingStrike", "endsOnObviousAction"];

//What a one-sided condition is aimed at, and anything the action pinned to it. Mirrors
//conditionResolution: `against: "opponent"` is filled in with the creature on the other side.
function conditionExtras(effect, opponentId) {
    const extras = {};
    if (effect.against === "opponent" && opponentId) extras.against = [opponentId];
    for (const key of CONDITION_PASSTHROUGH) if (effect[key] != null) extras[key] = effect[key];
    return extras;
}

//Applies a list of pre-resolved effects to a character and returns the updated character.
//opponentId is the creature on the other side of the action, for one-sided conditions.
export function applyEffectsToChar(char, effects, recapContext, ignoreHP = false, opponentId = null) {
    const { offGuardActions } = useGameDataStore.getState();
    const provenance = provenanceFrom(recapContext);
    let updated = { ...char, stats: { ...char.stats }, effects: [...(char.effects || [])] };

    effects.forEach(effect => {
        if (effect.type === "damage") {
            if (ignoreHP) return;
            //Persistent damage has no immediate HP loss (backend sets resolvedValue:0; condition handles it)
            if (effect.category === "persistent" || effect.resolvedValue === 0) return;
            if (effect.resolvedValue !== undefined) {
                //Temp HP absorbs before real HP
                updated = { ...updated, stats: { ...updated.stats, ...applyDamageToPools(updated.stats, effect.resolvedValue) } };
            } else {
                console.warn("applyEffectsToChar: damage effect missing resolvedValue", effect);
            }

        } else if (effect.type === "healing") {
            if (ignoreHP) return;
            if (effect.resolvedValue !== undefined) {
                //Fall back to currentHealth (no-op) rather than Infinity to prevent HP becoming unbounded
                const maxHealth = updated.stats.maxHealth ?? updated.stats.currentHealth ?? 0;
                updated = { ...updated, stats: { ...updated.stats, currentHealth: Math.min(maxHealth, updated.stats.currentHealth + effect.resolvedValue) } };
            } else {
                console.warn("applyEffectsToChar: healing effect missing resolvedValue", effect);
            }

        } else if (effect.type === "tempHP") {
            //Temp HP (e.g. Rage) doesn't stack - keep the higher pool
            updated = { ...updated, stats: { ...updated.stats, tempHP: Math.max(updated.stats.tempHP ?? 0, Math.max(0, effect.value ?? 0)) } };

        } else if (effect.type === "addCondition") {
            const condName = effect.condition.toLowerCase();
            //Persistent damage conditions: immunity blocks application; damageType stored for the turn-end tick
            if (condName.startsWith("persistent ") && effect.damageType) {
                const type = effect.damageType.toLowerCase();
                if ((updated.immunities ?? []).some(i => i.toLowerCase() === type)) return;
                const duration = hydrateDuration(effect.duration, recapContext);
                const existing = updated.effects.find(e => e.slug === condName);
                if (existing) {
                    //PF2e: same damage type doesn't stack - keep the higher amount
                    const newValue = Math.max(existing.value, effect.adjustBy ?? 1);
                    if (newValue > existing.value) {
                        const source = resolveConditionSource(existing, effect.adjustBy ?? 1, condName, provenance);
                        updated.effects = updated.effects.map(e =>
                            e.slug === condName ? { ...e, value: newValue, duration, source } : e
                        );
                    }
                } else {
                    updated.effects = [...updated.effects, {
                        slug: condName, value: effect.adjustBy || 1,
                        damageType: type, duration,
                        source: buildConditionSource(condName, provenance),
                        ...conditionExtras(effect, opponentId),
                    }];
                }
                return;
            }
            //Skip if a more severe condition already makes this one redundant (e.g. grabbed when restrained is present)
            if (isCoveredByHigher(condName, updated.effects)) return;
            const duration = hydrateDuration(effect.duration, recapContext);
            const existing = updated.effects.find(e => e.slug === condName);
            if (existing) {
                //Apply highest level; always refresh duration (PF2e: reapplication refreshes duration)
                const newValue = Math.max(existing.value, effect.adjustBy ?? 1);
                const source = resolveConditionSource(existing, effect.adjustBy ?? 1, condName, provenance);
                updated.effects = updated.effects.map(e =>
                    e.slug === condName ? { ...e, value: newValue, duration, source } : e
                );
            } else {
                //Remove less-severe conditions this one supersedes (e.g. remove grabbed when applying restrained)
                const toRemove = new Set(supersededBy(condName));
                if (toRemove.size) updated.effects = updated.effects.filter(e => !toRemove.has(e.slug));
                updated.effects = [...updated.effects, {
                    slug: condName, value: effect.adjustBy || 1, duration,
                    source: buildConditionSource(condName, provenance),
                    ...conditionExtras(effect, opponentId),
                }];
                //Sync off-guard sources when conditions that grant off-guard are applied (e.g. prone, grabbed)
                if (offGuardActions.includes(condName)) {
                    updated = manageOffGuardFrontend(updated, condName, "add");
                }
            }

        } else if (effect.type === "removeCondition") {
            const condName = effect.condition.toLowerCase();
            updated.effects = updated.effects.filter(e => e.slug !== condName);
            //Sync off-guard sources on removal too
            if (offGuardActions.includes(condName)) {
                updated = manageOffGuardFrontend(updated, condName, "remove");
            }
        }
    });

    return updated;
}
