import { targetCounterfactuals, entryCounterfactualTotals } from "../../utils/buildRecapEntry";

/*
    Version of the saved-battle payload. Bump whenever the stored battle or recap shape changes in a
    way an older snapshot cannot satisfy, and add the matching step to migrateSnapshot.

    1: original shape, no version field (anything unversioned is read as this)
    2: conditions carry a source stamp, recap entries carry conditionInstances (see conditionSource.js)
       and the dice mode each action was resolved under
    3: recap entries carry actorId and actorSide, so attribution stops depending on the actor's name
    4: off-guard became one hypothesis among several, so offGuardImpacts became counterfactualImpacts
       (see counterfactuals.js) and entries gained counterfactualTotals
*/
export const SNAPSHOT_VERSION = 4;

//Oldest version migrateSnapshot still knows how to bring forward
const MIN_SUPPORTED_VERSION = 1;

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

    /*
        2 -> 3: recap entries gained actorId/actorSide. The ids cannot be recovered, so summarizeRecap
        falls back to matching the actor's name against the saved parties for this battle, which is
        exactly the matching that goes wrong on a rename.
    */
    if (fromVersion < 3) {
        data = { ...data, schemaVersion: 3 };
        notes.push("Saved before actions recorded who took them, so damage is split by side using actor names.");
    }

    /*
        3 -> 4: off-guard stopped being the only hypothesis and became one entry in a counterfactual
        list. A pure rename, so nothing is lost and there is no note: the stored off-guard rows are
        exactly what the new shape calls the off-guard counterfactual.
    */
    if (fromVersion < 4) {
        const recap = {};
        Object.entries(data.recap ?? {}).forEach(([round, entries]) => {
            recap[round] = (entries ?? []).map(e => ({
                ...e,
                targets: (e.targets ?? []).map(t => ({ ...t, counterfactualImpacts: targetCounterfactuals(t) })),
                counterfactualTotals: entryCounterfactualTotals(e),
            }));
        });
        data = { ...data, recap, schemaVersion: 4 };
    }

    return { ok: true, data, fromVersion, notes };
}
