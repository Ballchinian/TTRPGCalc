import { useBattleStore } from "../../store/battleStore";
import { useRecapStore } from "../../store/recapStore";
import { useRewindStore } from "../../store/rewindStore";
import { targetCounterfactuals, entryCounterfactualTotals } from "../../utils/buildRecapEntry";
import { DICE_MODE_LABELS } from "../../data/diceModes";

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

//Average level of a side, or null when the battle has nobody on it
function averageLevel(party = []) {
    if (party.length === 0) return null;
    return party.reduce((sum, c) => sum + (c.level ?? 1), 0) / party.length;
}

/*
    Level gap between the two battles, per side. Two encounters fought at different levels produce
    damage totals that cannot be read against each other, and nothing else in the comparison would
    reveal it. Returns [] when both sides line up or a battle has no parties to measure.
*/
export function compareLevels(partiesA, partiesB, tolerance = 1) {
    return ["heroes", "foes"]
        .map(side => ({ side, a: averageLevel(partiesA?.[side]), b: averageLevel(partiesB?.[side]) }))
        .filter(({ a, b }) => a !== null && b !== null && Math.abs(a - b) > tolerance)
        .map(({ side, a, b }) => ({
            side: side === "heroes" ? "Heroes" : "Foes",
            a: Math.round(a * 10) / 10,
            b: Math.round(b * 10) / 10,
            gap: Math.round(Math.abs(a - b) * 10) / 10,
        }));
}

/*
    Settings that decide whether two battles can be put in the same table.

    "units" means the setting changes what a damage number means, so totals across a mismatch are not
    the same quantity and the comparison is invalid. "conduct" means the fight was run differently but
    the numbers are still damage, so the reader just needs to know.
*/
export const COMPARABILITY_SETTINGS = [
    { key: "diceMode", label: "Dice mode", kind: "units", format: v => DICE_MODE_LABELS[v] ?? "unrecorded" },
    { key: "ignoreHP", label: "Ignore HP changes", kind: "units", format: v => (v ? "on" : "off") },
    { key: "capOverkill", label: "Cap overkill damage", kind: "units", format: v => (v ? "on" : "off") },
    { key: "autoDecrementConditions", label: "Auto-tick durations", kind: "conduct", format: v => (v ? "on" : "off") },
    { key: "autoActions", label: "Ignore action cost", kind: "conduct", format: v => (v ? "on" : "off") },
    { key: "autoMAP", label: "Auto MAP", kind: "conduct", format: v => (v ? "on" : "off") },
];

/*
    Differences between two battles' settings, worst first. `kind: "units"` entries invalidate the
    comparison outright; `kind: "conduct"` entries are worth reading but leave the table meaningful.
*/
export function compareSettings(a = {}, b = {}) {
    return COMPARABILITY_SETTINGS
        .filter(s => (a?.[s.key] ?? null) !== (b?.[s.key] ?? null))
        .map(s => ({ key: s.key, label: s.label, kind: s.kind, a: s.format(a?.[s.key]), b: s.format(b?.[s.key]) }))
        .sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "units" ? -1 : 1));
}

/*
    Everything the compare table has to warn about, for a set of battles read against one baseline.
    Each battle is { id, name, summary, settings, parties, migrationNotes }. `migrationNotes` is what
    the migration could not vouch for, not the user's own note about the run.

    Every warning is measured against the baseline rather than between all pairs: a comparison here is
    a set of readings against one control, so a setting the baseline and one variant share is not worth
    reporting even when a third battle disagrees with both.
*/
export function comparisonWarnings(battles = [], baselineId = null) {
    const baseline = battles.find(b => b.id === baselineId) ?? battles[0] ?? null;
    const others = baseline ? battles.filter(b => b.id !== baseline.id) : [];
    const diffsPerBattle = others.map(b => ({ battle: b, diffs: compareSettings(baseline.settings, b.settings) }));
    const byKind = (kind) => diffsPerBattle
        .map(({ battle, diffs }) => ({ name: battle.name, diffs: diffs.filter(d => d.kind === kind) }))
        .filter(x => x.diffs.length > 0);

    return {
        baseline,
        others,
        //Settings that change what a damage number means, so the table is not a like-for-like reading
        invalidating: byKind("units"),
        //Settings that change how the fight was run while leaving the numbers the same quantity
        conduct: byKind("conduct"),
        levelGaps: others
            .map(b => ({ name: b.name, gaps: compareLevels(baseline.parties, b.parties) }))
            .filter(x => x.gaps.length > 0),
        //Battles whose own totals mix resolution modes, which no baseline can correct for
        mixedMode: battles.filter(b => Object.keys(b.summary.byDiceMode ?? {}).length > 1),
        unmatched: battles.filter(b => (b.summary.unmatchedActors ?? []).length > 0),
        migrationNotes: battles.filter(b => (b.migrationNotes ?? []).length > 0),
    };
}

/*
    How a figure in the compare table is scaled before it is read.

    Totals alone cannot answer "did the debuff build do more" across fights of different lengths: six
    rounds beats three on raw damage almost regardless of what was being tested. Per round and per
    action divide that out; percent asks what share of the fight's damage a line was worth, which is
    the contribution question stated directly.
*/
export const METRIC_VIEWS = [
    { key: "total", label: "Totals" },
    { key: "perRound", label: "Per round" },
    { key: "perAction", label: "Per action" },
    { key: "percent", label: "% of damage" },
];

/*
    Rescales one raw figure for the chosen view, given the summary it came from.

    `kind` says what the figure is: "count" for the divisors themselves (rounds, actions), which are
    left alone so the table keeps stating the shape of each fight; "damage" for figures that are part
    of the battle's damage total and so have a meaningful share of it; "plain" for everything else,
    which divides but has no total to be a percentage of.

    Returns null when the view cannot express that figure, so the caller shows a dash rather than a
    number nobody can interpret.
*/
export function rescaleMetric(value, view, summary, kind = "plain") {
    if (view === "total" || kind === "count") return value;
    if (view === "percent") {
        if (kind !== "damage") return null;
        return summary.totalDamage ? (value / summary.totalDamage) * 100 : null;
    }
    const divisor = view === "perRound" ? summary.rounds : summary.actions;
    return divisor ? value / divisor : null;
}

/*
    How a battle's actions were actually resolved, e.g. "Average" or "Average (14), Lucky rolls (3)".
    More than one mode named means the battle was run under mixed maths and its totals do not add up
    to a single quantity.
*/
export function describeDiceModes(summary) {
    const used = Object.entries(summary?.byDiceMode ?? {});
    if (used.length === 0) return "no actions";
    if (used.length === 1) return DICE_MODE_LABELS[used[0][0]] ?? used[0][0];
    return used
        .sort((x, y) => y[1] - x[1])
        .map(([mode, count]) => `${DICE_MODE_LABELS[mode] ?? mode} (${count})`)
        .join(", ");
}

/*
    Enough of a saved battle to recognise it without loading it, which would throw away whatever is in
    progress. Computed from the stored snapshot on demand rather than kept alongside the record: see
    this folder's history.md for why.

    Returns { ok: false, reason } for a snapshot the migration refuses, so a battle that cannot be read
    says so here rather than at the moment it is loaded.
*/
export function previewBattle(rawData) {
    const result = migrateSnapshot(rawData);
    if (!result.ok) return { ok: false, reason: result.reason };

    const parties = result.data?.battle?.parties ?? { heroes: [], foes: [] };
    const summary = summarizeRecap(result.data?.recap, parties);
    const conditions = Object.entries(summary.byCondition).sort((a, b) => b[1] - a[1]);

    return {
        ok: true,
        rounds: summary.rounds,
        actions: summary.actions,
        heroes: (parties.heroes ?? []).map(c => c.name),
        foes: (parties.foes ?? []).map(c => c.name),
        totalDamage: summary.totalDamage,
        diceModes: describeDiceModes(summary),
        //The condition that moved the most damage, which is usually what the run was about
        topCondition: conditions.length > 0 ? { name: conditions[0][0], damage: conditions[0][1] } : null,
        notes: result.notes,
    };
}

//Heroes above foes, then anything the parties could not place
const sideRank = (side) => (side === "hero" ? 0 : side === "foe" ? 1 : 2);

/*
    One row per character for the compare table's per-actor section, unioned across every battle in the
    set: { key, name, side, damageByBattle: { [battleId]: damage } }. A battle where that character
    never acted simply has no entry, which reads as 0.

    Rows are keyed on sourceID (the saved character a battle copy was made from) plus the display name,
    not on the battle character's own id: that id is minted when the character is added to a fight, so
    it never matches the same character in a second run. The name is part of the key so two copies of
    one stat block ("Goblin" and "Goblin (2)") stay separate rows. An actor with no sourceID falls back
    to its name alone, which is why two unrelated characters sharing a name merge into one row there.
*/
export function actorRows(battles = [], baselineId = null) {
    const baseline = battles.find(b => b.id === baselineId) ?? battles[0] ?? null;
    const rows = new Map();

    battles.forEach(b => {
        Object.values(b.summary.byActor ?? {}).forEach(a => {
            const key = a.sourceId ? `${a.sourceId}:${a.name}` : `name:${a.name}`;
            if (!rows.has(key)) rows.set(key, { key, name: a.name, side: a.side, damageByBattle: {} });
            const row = rows.get(key);
            row.damageByBattle[b.id] = (row.damageByBattle[b.id] ?? 0) + a.damage;
            //The baseline names the row, so the control's labels are the ones read down the table
            if (baseline && b.id === baseline.id) { row.name = a.name; row.side = a.side; }
        });
    });

    return [...rows.values()].sort((x, y) => {
        const bySide = sideRank(x.side) - sideRank(y.side);
        if (bySide !== 0) return bySide;
        const byDamage = (y.damageByBattle[baseline?.id] ?? 0) - (x.damageByBattle[baseline?.id] ?? 0);
        return byDamage !== 0 ? byDamage : x.name.localeCompare(y.name);
    });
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

/*
    Who a recap entry's actor is, resolved against the saved parties. The entry's actorId is the only
    trustworthy key: names are editable and duplicated names get suffixed, so a rename between the
    fight and the save silently moves damage to the wrong side. Falls back to the name only for
    recaps written before entries carried an id (snapshot version < 3).

    `matched: false` means nobody in the saved parties answers to this actor, which the caller warns
    about rather than swallowing. Their damage is still attributed from the side the entry recorded,
    because a character deleted mid-fight still dealt it.
*/
function resolveActor(entry, byId, byName) {
    const name = entry.actorName ?? "(unnamed)";
    if (entry.actorId) {
        const member = byId.get(entry.actorId);
        return member
            ? { key: entry.actorId, id: entry.actorId, sourceId: member.sourceId, name: member.name, side: member.side, matched: true }
            : { key: entry.actorId, id: entry.actorId, sourceId: null, name, side: entry.actorSide ?? null, matched: false };
    }
    const member = byName.get(name);
    return member
        ? { key: member.id ?? `name:${name}`, id: member.id ?? null, sourceId: member.sourceId, name, side: member.side, matched: true }
        : { key: `name:${name}`, id: null, sourceId: null, name, side: entry.actorSide ?? null, matched: false };
}

//Aggregates a recap history ({ [round]: [entries] }) into comparison metrics. Damage figures come
//straight from the recap entries the simulator already computes, so this never resolves anything again.
//`parties` (the saved battle's { heroes, foes }) is what actors are matched against; omit it and the
//side split stays 0 and nothing is reported as unmatched, since there is nothing to match against.
export function summarizeRecap(recap = {}, parties = null) {
    const byId = new Map();
    const byName = new Map();
    ["heroes", "foes"].forEach(key => {
        const side = key === "heroes" ? "hero" : "foe";
        (parties?.[key] ?? []).forEach(c => {
            //sourceID is the character the battle copy was made from, and is the only id stable across
            //battles: a battle character's own id is minted per add, so it never matches another battle
            const member = { side, name: c.name, sourceId: c.sourceID ?? null, id: c.id ?? null };
            if (c.id) byId.set(c.id, member);
            byName.set(c.name, member);
        });
    });
    const hasParties = byId.size > 0 || byName.size > 0;

    const summary = {
        rounds: Object.keys(recap).length,
        actions: 0,
        totalDamage: 0,
        heroDamage: 0,        //damage dealt by hero-side actors
        foeDamage: 0,         //damage dealt by foe-side actors
        conditionDamage: 0,   //extra damage attributed to conditions (frightened, enfeebled, ...) via per-condition impacts
        offGuardDamage: 0,    //"if off-guard" damage gain the recap tracks separately from conditionBreakdown
        critSpecDamage: 0,
        //Damage that never reached HP. Tracked apart from damage dealt so a defensive or debuff-heavy
        //build can be measured on what it removed from the fight, not only on what it added.
        damagePrevented: 0,
        preventedByResistance: 0,
        preventedByImmunity: 0,
        preventedByTempHP: 0,
        preventedByDebuffs: 0,
        addedByWeakness: 0,
        kills: 0,
        //actorId (or "name:<name>" for a recap with no ids) -> { id, sourceId, name, side, damage }.
        //Keyed on identity rather than name so two characters sharing a display name never merge.
        byActor: {},
        //Actors the saved parties do not account for. Their damage is still in the totals, so the
        //comparison stays honest, but the side split for them cannot be trusted.
        unmatchedActors: [],
        byCondition: {},      //conditionName -> total damage added
        //Modes the actions were actually resolved under: { avg: 12, luck: 3 }. More than one key means
        //the battle was run under mixed maths and its totals do not add up to a single quantity.
        byDiceMode: {},
    };

    Object.values(recap).forEach(entries => {
        (entries ?? []).forEach(e => {
            const dmg = e.totalDamage ?? 0;
            summary.actions += 1;
            summary.totalDamage += dmg;
            const actor = resolveActor(e, byId, byName);
            if (actor.side === "hero") summary.heroDamage += dmg;
            else if (actor.side === "foe") summary.foeDamage += dmg;
            summary.offGuardDamage += e.totalOffGuardGain ?? 0;
            if (!summary.byActor[actor.key]) {
                summary.byActor[actor.key] = { id: actor.id, sourceId: actor.sourceId, name: actor.name, side: actor.side, damage: 0 };
            }
            summary.byActor[actor.key].damage += dmg;
            if (hasParties && !actor.matched && !summary.unmatchedActors.some(u => u.key === actor.key)) {
                summary.unmatchedActors.push({ key: actor.key, name: actor.name, side: actor.side });
            }
            //Entries saved before the mode was stamped group under "unrecorded" rather than being dropped
            const mode = e.diceMode ?? "unrecorded";
            summary.byDiceMode[mode] = (summary.byDiceMode[mode] ?? 0) + 1;
            (e.critSpecImpacts ?? []).forEach(c => { summary.critSpecDamage += c.damage ?? c.damageGain ?? 0; });

            const prevented = e.totalDamagePrevented ?? {};
            summary.preventedByResistance += prevented.resistance ?? 0;
            summary.preventedByImmunity += prevented.immunity ?? 0;
            summary.preventedByTempHP += prevented.tempHP ?? 0;
            summary.preventedByDebuffs += prevented.debuffs ?? 0;
            summary.damagePrevented +=
                (prevented.resistance ?? 0) + (prevented.immunity ?? 0) + (prevented.tempHP ?? 0) + (prevented.debuffs ?? 0);
            summary.addedByWeakness += e.totalDamageAddedByWeakness ?? 0;

            Object.entries(e.conditionBreakdown ?? {}).forEach(([name, dmg]) => {
                summary.conditionDamage += dmg;
                summary.byCondition[name] = (summary.byCondition[name] ?? 0) + dmg;
            });
            (e.targets ?? []).forEach(t => { if (t.wasKilled) summary.kills += 1; });
        });
    });

    return summary;
}
