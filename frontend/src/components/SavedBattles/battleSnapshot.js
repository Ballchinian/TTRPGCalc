import { useBattleStore } from "../../store/battleStore";
import { useRecapStore } from "../../store/recapStore";
import { useRewindStore } from "../../store/rewindStore";
import { SNAPSHOT_VERSION, migrateSnapshot } from "./snapshotMigration";

//Captures the current battle (the persisted battleStore shape) + recap history into a plain object
//suitable for the backend. Transient UI state (mode, pendingAction, logs) is intentionally dropped.
export function serializeCurrentBattle() {
    const b = useBattleStore.getState();
    return {
        schemaVersion: SNAPSHOT_VERSION,
        battle: {
            parties: b.parties,
            target: {
                activeActor: b.target.activeActor,
                selectedTargetCharacters: b.target.selectedTargetCharacters,
            },
            action: {
                selected: b.action.selected,
                selectedType: b.action.selectedType,
                targetType: b.action.targetType,
            },
            settings: b.settings,
            round: b.round,
            initiative: b.initiative,
        },
        recap: useRecapStore.getState().recapHistory,
    };
}

//Restores a serialized battle into the live stores, resetting transient state so the simulator
//opens cleanly. Throws on a snapshot migrateSnapshot refuses, so callers surface the reason rather
//than loading a half-understood battle. `loaded` ({ id, name }) tags which saved slot this battle
//came from so the Save dialog can default to updating it; null for a fresh battle.
export function restoreBattle(rawData, loaded = null) {
    const result = migrateSnapshot(rawData);
    if (!result.ok) throw new Error(result.reason);
    const data = result.data;
    const battle = data?.battle ?? {};
    const current = useBattleStore.getState();
    useBattleStore.setState({
        parties: battle.parties ?? { heroes: [], foes: [] },
        target: {
            mode: null,
            activeActor: battle.target?.activeActor ?? null,
            selectedTargetCharacters: battle.target?.selectedTargetCharacters ?? [],
        },
        action: {
            selected: battle.action?.selected ?? "",
            selectedType: battle.action?.selectedType ?? "",
            targetType: battle.action?.targetType ?? "",
            choosing: false,
        },
        //Card size is how this browser likes to read a board, not part of the fight that was recorded
        settings: { ...(battle.settings ?? current.settings), compactCards: current.settings.compactCards },
        round: battle.round ?? 1,
        initiative: battle.initiative ?? { order: [], turnIndex: 0 },
        log: {},
        error: "",
        pendingAction: null,
        pendingNichePrompts: [],
        expiringConditions: [],
        persistCheckResults: [],
        loadedBattle: loaded,
    });
    useRecapStore.setState({ recapHistory: data?.recap ?? {} });
    //The steps describe the battle being replaced, so stepping back would restore a different fight
    useRewindStore.getState().clearRewind();
    markBattleSaved();
}

/*
    Cheap 32 bit hash (FNV-1a) of a string. Only ever used to notice that the battle has changed since
    it was last saved, so a collision costs one missed warning and never wrong data. Storing the whole
    serialized battle instead would double what the persisted battle costs in localStorage.
*/
function fingerprint(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
}

/*
    Fingerprint of the parts of the battle that represent work: who is in it and in what state, how far
    it has run, and the recap. Deliberately not the whole snapshot: the selected action and the
    highlighted target are UI position, and warning that they are unsaved would train the warning out.
*/
function battleFingerprint() {
    const b = useBattleStore.getState();
    return fingerprint(JSON.stringify({
        parties: b.parties,
        round: b.round,
        initiative: b.initiative,
        recap: useRecapStore.getState().recapHistory,
    }));
}

//Stamps the battle as saved as it currently stands. Called after a save and after a load, because a
//just-loaded battle is by definition identical to what is stored.
export function markBattleSaved() {
    useBattleStore.getState().setLastSavedSignature(battleFingerprint());
}

/*
    True when the battle in progress holds work that is not in any saved slot. Loading another battle
    replaces it outright, so this is what stands between an experiment and losing it.

    A battle with no combatants is never worth warning about, however far it has drifted.
*/
export function hasUnsavedChanges() {
    if (!currentBattleHasContent()) return false;
    const { lastSavedSignature } = useBattleStore.getState();
    if (!lastSavedSignature) return true;
    return battleFingerprint() !== lastSavedSignature;
}

//True when there's something worth saving (at least one combatant on either side).
export function currentBattleHasContent() {
    const { parties } = useBattleStore.getState();
    return (parties.heroes?.length ?? 0) + (parties.foes?.length ?? 0) > 0;
}
