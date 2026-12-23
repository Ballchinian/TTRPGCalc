import { useBattleStore } from '../store/battleStore';
import { useRecapStore } from '../store/recapStore';
import { useRewindStore } from '../store/rewindStore';
/*
    What a resolved action does to a character, from the server's copy. It moved so a pinned line
    could be applied inside the plan mode loop, where there is no store to write through: the choose
    branch below is the path a pin takes, and it is the one carrying the condition hierarchy.
*/
import {
    applyEffectsToChar as engineApplyEffects, commitResolved,
} from '../../../backend/modules/encounter/commit.js';
import { buildRecapEntry } from './buildRecapEntry';
import { queueCritSpecPrompts } from './critSpecPrompts';
import { usePlanRecorderStore } from '../store/planRecorderStore';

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
        pendingAction.updatedTargets.forEach(updated => {
            updateCharacterInList(updated.side, updated.id, c => ({
                //The engine hydrates the turn-relative durations and resyncs the off-guard ledger
                ...commitResolved(c, updated, recapContext),
                stats: pendingAction.ignoreHP
                    ? { ...updated.stats, currentHealth: c.stats.currentHealth }
                    : updated.stats,
                actionsRemaining: c.actionsRemaining,
            }));
        });

        /*
            With ignoreHP on, the backend caps HP at its floor and ceiling but the recap reports
            uncapped totals, so theoreticalHP may go below 0 or above maxHealth. buildRecapEntry's
            Math.max(0, ...) clamps it for display.
        */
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

        /*
            With ignoreHP on, HP does not change in the store but the recap still shows the damage, so
            what HP would be is carried forward in theoreticalHPs for buildRecapEntry
        */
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
        //The one place a chosen degree exists: the resolver rolled nothing, so the recording takes it here
        usePlanRecorderStore.getState().recordOutcome(targetId, applyKey);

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

/*
    Kept under this name and signature because critSpecPrompts and the tests call it that way. The
    rules themselves are the engine's, so a pinned line in a loop and a chosen outcome in the
    simulator apply a condition by exactly the same code.
*/
export const applyEffectsToChar = (char, effects, recapContext, ignoreHP = false, opponentId = null) =>
    engineApplyEffects(char, effects, recapContext, { ignoreHP, opponentId });
