import { useState, useMemo } from "react";
import { useBattleStore } from "../../../store/battleStore";
import { useGameDataStore } from "../../../store/gameDataStore";
import { manageOffGuardFrontend } from "../../utility/manageOffGuard";
import { OFF_GUARD } from "../../../data/effectNames";
import { isCoveredByHigher, supersededBy } from "../../../data/conditionHierarchy";
import { UNRECORDED_ORIGIN } from "../../../data/conditionOrigins";
import { buildConditionSource } from "../../../utils/conditionSource";
import { provenanceFromChoice } from "./ConditionSourcePicker";
import { ACTOR_DURATIONS } from "../../../data/durationDefs";

const MAX_STACK = 99;

export function useCharacterCardActions(character) {
    const [addingEffect, setAddingEffect] = useState(false);
    const [pendingEffect, setPendingEffect] = useState(null);
    const [stackEdit, setStackEdit] = useState(null); //{ effect, inputValue }|null
    //The condition a counteract attempt is open against, or null
    const [counteracting, setCounteracting] = useState(null);
    /*
        What a hand-toggled off-guard is credited to. Flanking by default because that is what the
        box is nearly always used for, and crediting it to nobody is the honest reading: two players
        standing on opposite sides did not spend anything on it (see data/conditionOrigins).
    */
    const [offGuardOrigin, setOffGuardOrigin] = useState("flanking");

    const updateCharacterInList = useBattleStore(state => state.updateCharacterInList);
    const refillResources = useBattleStore(state => state.refillResources);
    const deleteCharacterFromList = useBattleStore(state => state.deleteCharacterFromList);
    const selectTarget = useBattleStore(state => state.selectTarget);
    const setError = useBattleStore(state => state.setError);
    const setLog = useBattleStore(state => state.setLog);
    const target = useBattleStore(state => state.target);
    const action = useBattleStore(state => state.action);
    const round = useBattleStore(state => state.round);
    const parties = useBattleStore(state => state.parties);
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const offGuardActions = useGameDataStore(state => state.offGuardActions);

    const filteredEffects = useMemo(
        () => Array.isArray(globalEffects) ? globalEffects.map(e => e.name) : [],
        [globalEffects]
    );

    //The same rule selectTarget applies with no mode set: a click lands on the target list without entering a mode
    const canTargetDirectly = !target.mode && (action.targetType === "single" || action.targetType === "aoe");

    const everyone = [...parties.heroes, ...parties.foes];
    //Who is attempting the counteract; without one there is nobody to roll it
    const activeActorLive = target.activeActor ? everyone.find(c => c.id === target.activeActor.id) ?? null : null;
    //Everyone this creature could be hidden from, for the "unseen by" pills on a visibility condition
    const otherCombatants = everyone.filter(c => c.id !== character.id).map(c => ({ id: c.id, name: c.name, side: c.side }));
    //Conditions feeding off-guard (prone, grabbed, ...). While any is present the source is theirs.
    const offGuardFedBy = (character.offGuardSources || []).filter(src => src !== "manual" && src !== OFF_GUARD);
    const sourceProvenance = (choice) => provenanceFromChoice(choice, everyone, round ?? 1);

    const getEffectInfo = (name) =>
        globalEffects?.find(e => e.name.toLowerCase() === name.toLowerCase()) ?? null;

    const syncOffGuard = (c, effectName, op) => {
        if (!offGuardActions.includes(effectName)) return c;
        return manageOffGuardFrontend({ ...c, offGuardSources: [...(c.offGuardSources || [])] }, effectName, op);
    };

    const handleSelectEffect = (name) => {
        const nameLower = name.toLowerCase();
        if (nameLower === "persistent") {
            setPendingEffect({ name: "persistent", durationType: "manual", remaining: 1, damageType: "", damageAmount: 1, source: UNRECORDED_ORIGIN });
            return;
        }
        const def = getEffectInfo(name)?.defaultDuration;
        setPendingEffect({ name, durationType: def?.type ?? "manual", remaining: 1, source: UNRECORDED_ORIGIN });
    };

    const handleConfirmEffect = () => {
        if (!pendingEffect) return;
        const { name, durationType, remaining } = pendingEffect;
        const needsActor = ACTOR_DURATIONS.has(durationType);
        if (needsActor && !target.activeActor) {
            setError("Select an active actor before using this duration type.");
            return;
        }
        const duration =
            durationType === "rounds" ? { type: "rounds", remaining } :
            //All three run on the applier's turn, so each carries whose turn that is and when it started
            (durationType === "endOfNextTurn" || durationType === "startOfNextTurn" || durationType === "sustained")
                ? { type: durationType, actorId: target.activeActor.id, actorName: target.activeActor.name, appliedRound: round ?? 1 } :
            durationType === "currentTurn" ? { type: "currentTurn", actorId: target.activeActor.id } :
            durationType === "startOfTargetTurn" ? { type: "startOfTargetTurn", appliedRound: round ?? 1 } :
            { type: durationType };

        if (name.toLowerCase() === "persistent") {
            const { damageType, damageAmount } = pendingEffect;
            if (!damageType?.trim()) { setError("Select a damage type for persistent damage."); return; }
            if (!damageAmount || damageAmount < 1) { setError("Damage amount must be at least 1."); return; }
            const fullName = `persistent ${damageType.toLowerCase().trim()}`;
            updateCharacterInList(character.side, character.id, c => ({
                ...c,
                effects: [
                    ...(c.effects || []).filter(e => e.slug !== fullName),
                    {
                        slug: fullName, value: damageAmount, damageType: damageType.toLowerCase().trim(), duration,
                        source: buildConditionSource(fullName, sourceProvenance(pendingEffect.source)),
                    },
                ],
            }));
            setPendingEffect(null);
            setAddingEffect(false);
            return;
        }

        const nameLower = name.toLowerCase();
        /*
            A visibility condition can name the creatures it hides this one from. Naming nobody
            leaves the field off, which every reader takes as "from everyone".
        */
        const against = pendingEffect.against?.length > 0 ? { against: [...pendingEffect.against] } : {};
        if (!character.effects?.some(e => e.slug === nameLower) && !isCoveredByHigher(nameLower, character.effects || [])) {
            const toRemove = new Set(supersededBy(nameLower));
            updateCharacterInList(character.side, character.id, c => {
                const filtered = toRemove.size ? (c.effects || []).filter(e => !toRemove.has(e.slug)) : (c.effects || []);
                /*
                    Applied by hand, so the applier is whatever the player named in the source picker
                    rather than whoever happens to be the selected active actor. Left unnamed it
                    credits nobody, which is what an unexplained condition is worth.
                */
                const next = { ...c, effects: [...filtered, {
                    slug: nameLower, value: 1, description: getEffectInfo(name)?.description, duration,
                    source: buildConditionSource(nameLower, sourceProvenance(pendingEffect.source)),
                    ...against,
                }] };
                return syncOffGuard(next, nameLower, "add");
            });
        }
        setPendingEffect(null);
        setAddingEffect(false);
    };

    const handleChangedEffect = (effect) => {
        const name = effect.slug.toLowerCase();
        if (name === OFF_GUARD) {
            /*
                Off-guard isn't stack-editable like a normal badge. If a condition (prone, grabbed, ...)
                is feeding it, it can only be cleared by removing that source. If nothing is feeding it,
                it's a manual application the player added, so let the badge clear it directly.
            */
            if (offGuardFedBy.length > 0) {
                setError(`Off-guard is coming from ${offGuardFedBy.join(", ")} - remove that to clear it (or use the box below).`);
                return;
            }
            updateCharacterInList(character.side, character.id, c =>
                manageOffGuardFrontend({ ...c, effects: [...(c.effects || [])], offGuardSources: [...(c.offGuardSources || [])] }, "manual", "remove"));
            return;
        }
        if (name.startsWith("persistent ")) {
            setStackEdit({
                effect,
                inputValue: String(effect.value),
                durationType: effect.duration?.type ?? "manual",
                remaining: effect.duration?.remaining ?? 1,
                isPersistent: true,
                damageType: effect.damageType ?? name.replace("persistent ", ""),
            });
            return;
        }
        setStackEdit({
            effect,
            inputValue: String(effect.value),
            durationType: effect.duration?.type ?? "manual",
            remaining: effect.duration?.remaining ?? 1,
        });
    };

    const handleConfirmStackEdit = () => {
        if (!stackEdit) return;
        const { effect, inputValue, durationType, remaining, isPersistent, damageType } = stackEdit;
        const parsed = Number(inputValue);
        if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_STACK) return;
        const name = effect.slug.toLowerCase();
        const needsActor = ACTOR_DURATIONS.has(durationType);
        if (needsActor && !target.activeActor) {
            setError("Select an active actor before using this duration type.");
            return;
        }
        const duration =
            durationType === "rounds" ? { type: "rounds", remaining } :
            (durationType === "endOfNextTurn" || durationType === "startOfNextTurn" || durationType === "sustained")
                ? { type: durationType, actorId: target.activeActor?.id, actorName: target.activeActor?.name, appliedRound: round ?? 1 } :
            durationType === "currentTurn" ? { type: "currentTurn", actorId: target.activeActor?.id } :
            { type: durationType };

        if (isPersistent) {
            const newType = (damageType ?? "").toLowerCase().trim();
            const newName = newType ? `persistent ${newType}` : name;
            updateCharacterInList(character.side, character.id, c => {
                if (parsed === 0) return { ...c, effects: (c.effects || []).filter(e => e.slug !== name) };
                //Remove old entry and any collision with the new name, then insert updated
                const filtered = (c.effects || []).filter(e => e.slug !== name && e.slug !== newName);
                //Editing an existing condition keeps its provenance; only a fresh application makes a new one
                const source = (c.effects || []).find(e => e.slug === name)?.source
                    ?? buildConditionSource(newName, { round: round ?? 1 });
                return { ...c, effects: [...filtered, { slug: newName, value: parsed, damageType: newType, duration, source }] };
            });
            setStackEdit(null);
            return;
        }

        updateCharacterInList(character.side, character.id, c => {
            if (parsed === 0) {
                const next = { ...c, effects: (c.effects || []).filter(e => e.slug !== name) };
                return syncOffGuard(next, name, "remove");
            }
            //When upgrading level: also remove conditions now covered by this one
            const toRemove = new Set(supersededBy(name));
            const baseEffects = toRemove.size ? (c.effects || []).filter(e => !toRemove.has(e.slug)) : (c.effects || []);
            const next = { ...c, effects: baseEffects.map(e => e.slug === name ? { ...e, value: parsed, duration } : e) };
            return next;
        });
        setStackEdit(null);
    };

    const handleHealthChange = (rawValue) => {
        const parsed = parseInt(rawValue, 10);
        if (Number.isNaN(parsed)) return;
        const clamped = Math.min(character.stats?.maxHealth ?? 0, Math.max(0, parsed));
        updateCharacterInList(character.side, character.id, c => ({ ...c, stats: { ...c.stats, currentHealth: clamped } }));
    };

    const handleOffGuardToggle = (e) => {
        e.stopPropagation();
        const isOffGuard = (character.effects || []).some(ef => ef.slug === OFF_GUARD);
        updateCharacterInList(character.side, character.id, c => {
            const copy = { ...c, effects: [...(c.effects || [])], offGuardSources: [...(c.offGuardSources || [])] };
            return manageOffGuardFrontend(copy, "manual", isOffGuard ? "remove" : "add", sourceProvenance(offGuardOrigin));
        });
    };

    //Correcting the source of an off-guard already on the board. The instance id is kept: it is the
    //same application, so re-minting it would split its damage into two rows in the recap.
    const handleOffGuardOriginChange = (choice) => {
        setOffGuardOrigin(choice);
        const existing = (character.effects || []).find(ef => ef.slug === OFF_GUARD);
        if (!existing || offGuardFedBy.length > 0) return;
        const fresh = buildConditionSource(OFF_GUARD, sourceProvenance(choice));
        updateCharacterInList(character.side, character.id, c => ({
            ...c,
            effects: (c.effects || []).map(e => e.slug === OFF_GUARD
                ? { ...e, source: { ...fresh, instanceId: e.source?.instanceId ?? fresh.instanceId } }
                : e),
        }));
    };

    //Counteracting removes the condition outright, so it reads in the log rather than only on the card
    const resolveCounteract = (result) => {
        const effect = counteracting;
        setCounteracting(null);
        if (!effect) return;
        const actorName = activeActorLive?.name ?? "Someone";
        const verdict = result.works
            ? `counteracted ${effect.slug} on ${character.name}`
            : `failed to counteract ${effect.slug} on ${character.name}`;
        const body = `${verdict} (${result.outcome} against DC ${result.dc}, rank ${result.counteractRank} against rank ${result.targetRank}).`;
        setLog({ lines: [{ name: `${actorName} -> Counteract`, body }], mainLine: `${actorName} -> Counteract: ${body}` });
        if (!result.works) return;
        updateCharacterInList(character.side, character.id, c => {
            const next = { ...c, effects: (c.effects || []).filter(e => e.slug !== effect.slug) };
            return syncOffGuard(next, effect.slug, "remove");
        });
    };

    //Back to full, for rerunning the same fight without rebuilding the character
    const handleRefillResources = (e) => {
        e.stopPropagation();
        refillResources(character.side, character.id);
    };

    /*
        Spent actions stay right-packed, the way spendActions leaves them: clicking an unspent pip
        takes the last one still green rather than the one under the cursor, and clicking a spent pip
        gives back the earliest one. Toggling the clicked pip itself would strand a green square to
        the right of a grey one, which reads as an action the actor cannot actually take.
    */
    const handleActionClick = (index) => {
        //Read live state inside updater to avoid stale closure from rapid clicks
        updateCharacterInList(character.side, character.id, c => {
            const current = c.actionsRemaining || [true, true, true];
            const next = [...current];
            const moved = next[index] ? next.lastIndexOf(true) : next.indexOf(false);
            if (moved !== -1) next[moved] = !next[moved];
            return { ...c, actionsRemaining: next };
        });
    };

    return {
        //UI state
        addingEffect, setAddingEffect,
        pendingEffect, setPendingEffect,
        stackEdit, setStackEdit,
        counteracting, setCounteracting, resolveCounteract,
        counteractActor: activeActorLive,
        MAX_STACK,
        //Derived
        isActiveActor: target.activeActor?.id === character.id,
        isTargetCharacters: target.selectedTargetCharacters?.some(t => t.id === character.id) ?? false,
        isOffGuard: (character.effects || []).some(e => e.slug === OFF_GUARD),
        canTargetDirectly,
        clickSelects: !!target.mode || canTargetDirectly,
        offGuardOrigin, offGuardFedBy,
        hasActiveActor: !!target.activeActor,
        filteredEffects,
        otherCombatants,
        //Store actions exposed for JSX use
        selectTarget, deleteCharacterFromList,
        //Handlers
        handleSelectEffect, handleConfirmEffect, handleChangedEffect,
        handleConfirmStackEdit, handleHealthChange, handleOffGuardToggle, handleOffGuardOriginChange, handleActionClick,
        handleRefillResources,
    };
}
