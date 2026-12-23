import { DICE_MODE_LABELS } from "../../data/diceModes";
import { migrateSnapshot } from "./snapshotMigration";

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
