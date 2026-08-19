import { useBattleStore } from "../../store/battleStore";
import { useRecapStore } from "../../store/recapStore";

/*
    Version of the saved-battle payload. Bump whenever the stored battle or recap shape changes in a
    way an older snapshot cannot satisfy, and add the matching step to migrateSnapshot.

    1: original shape, no version field (anything unversioned is read as this)
    2: conditions carry a source stamp and recap entries carry conditionInstances (see conditionSource.js)
*/
export const SNAPSHOT_VERSION = 2;

//Oldest version migrateSnapshot still knows how to bring forward
const MIN_SUPPORTED_VERSION = 1;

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

/*
    Brings a stored snapshot up to SNAPSHOT_VERSION, or refuses it. Returns
    { ok: true, data, fromVersion, notes } or { ok: false, reason }.

    Refusing matters more than migrating: a snapshot that is silently read at the wrong shape
    produces a comparison table of plausible but wrong numbers, which is worse than no table.
*/
export function migrateSnapshot(raw) {
    if (!raw || typeof raw !== "object" || typeof raw.battle !== "object" || raw.battle === null) {
        return { ok: false, reason: "This saved battle is empty or malformed." };
    }

    //Unversioned snapshots predate the version field, so they are version 1 by definition
    const fromVersion = Number.isFinite(raw.schemaVersion) ? raw.schemaVersion : 1;

    if (fromVersion > SNAPSHOT_VERSION) {
        return {
            ok: false,
            reason: `This battle was saved by a newer version of the app (format ${fromVersion}, this app reads ${SNAPSHOT_VERSION}). Refresh the page to update.`,
        };
    }
    if (fromVersion < MIN_SUPPORTED_VERSION) {
        return {
            ok: false,
            reason: `This battle uses a format too old to read (${fromVersion}). Delete it and save the encounter again.`,
        };
    }

    let data = raw;
    const notes = [];

    /*
        1 -> 2: conditions gained a source stamp and recap entries gained conditionInstances. Neither
        can be reconstructed after the fact, so the migration only fills the shape and flags that
        per-applier attribution is unavailable for this battle.
    */
    if (fromVersion < 2) {
        const recap = {};
        Object.entries(data.recap ?? {}).forEach(([round, entries]) => {
            recap[round] = (entries ?? []).map(e => ({ ...e, conditionInstances: e.conditionInstances ?? {} }));
        });
        data = { ...data, recap, schemaVersion: 2 };
        notes.push("Saved before conditions recorded who applied them, so damage cannot be split by applier.");
    }

    return { ok: true, data, fromVersion, notes };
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
        settings: battle.settings ?? current.settings,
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
}

//True when there's something worth saving (at least one combatant on either side).
export function currentBattleHasContent() {
    const { parties } = useBattleStore.getState();
    return (parties.heroes?.length ?? 0) + (parties.foes?.length ?? 0) > 0;
}

//Aggregates a recap history ({ [round]: [entries] }) into comparison metrics. Damage figures come
//straight from the recap entries the simulator already computes, so this never resolves anything again.
//`parties` (the saved battle's { heroes, foes }) lets us split damage output by the acting side; names
//are unique across both parties, so actorName -> side is unambiguous. Omit it and the split stays 0.
export function summarizeRecap(recap = {}, parties = null) {
    const sideByName = new Map();
    (parties?.heroes ?? []).forEach(c => sideByName.set(c.name, "hero"));
    (parties?.foes ?? []).forEach(c => sideByName.set(c.name, "foe"));

    const summary = {
        rounds: Object.keys(recap).length,
        actions: 0,
        totalDamage: 0,
        heroDamage: 0,        //damage dealt by hero-side actors
        foeDamage: 0,         //damage dealt by foe-side actors
        conditionDamage: 0,   //extra damage attributed to conditions (frightened, enfeebled, ...) via per-condition impacts
        offGuardDamage: 0,    //"if off-guard" damage gain the recap tracks separately from conditionBreakdown
        critSpecDamage: 0,
        kills: 0,
        byActor: {},          //actorName -> total damage dealt
        byCondition: {},      //conditionName -> total damage added
    };

    Object.values(recap).forEach(entries => {
        (entries ?? []).forEach(e => {
            const dmg = e.totalDamage ?? 0;
            summary.actions += 1;
            summary.totalDamage += dmg;
            const side = sideByName.get(e.actorName);
            if (side === "hero") summary.heroDamage += dmg;
            else if (side === "foe") summary.foeDamage += dmg;
            summary.offGuardDamage += e.totalOffGuardGain ?? 0;
            summary.byActor[e.actorName] = (summary.byActor[e.actorName] ?? 0) + dmg;
            (e.critSpecImpacts ?? []).forEach(c => { summary.critSpecDamage += c.damage ?? c.damageGain ?? 0; });
            Object.entries(e.conditionBreakdown ?? {}).forEach(([name, dmg]) => {
                summary.conditionDamage += dmg;
                summary.byCondition[name] = (summary.byCondition[name] ?? 0) + dmg;
            });
            (e.targets ?? []).forEach(t => { if (t.wasKilled) summary.kills += 1; });
        });
    });

    return summary;
}
