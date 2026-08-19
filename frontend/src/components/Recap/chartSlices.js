import { allEntries } from "./recapSummary";
import { entryCounterfactualTotals } from "../../utils/buildRecapEntry";

/*
    The two pies: where the damage on the board came from, and what was kept off it.

    The first one exists to separate a combatant's own damage from the damage their conditions handed
    everyone else, which is the whole measure of a debuff caster. The two must not be added twice: a
    condition's gain is already inside the damage the attacker dealt, so the attacker's own slice is
    their total minus every gain credited to a condition, and the gains become slices of their own.

    Flanking, aid and cover are not modelled as attributable sources yet, so anything they enabled
    arrives here with no applier and lands in the neutral slice rather than being credited to a
    player. Section 4 of toDo.md is what would separate them.
*/

const applierKey = (who) => who?.id ?? who?.name ?? null;

//Shades within one hue, dark to light, so a six-strong party never merges into one block of colour
function ramp(hue, saturation, count) {
    if (count <= 1) return [`hsl(${hue}, ${saturation}%, 48%)`];
    return Array.from({ length: count }, (_, i) =>
        `hsl(${hue}, ${saturation}%, ${Math.round(32 + (i * 34) / (count - 1))}%)`);
}

const HUES = {
    damage: { hue: 0, saturation: 68 },      //red: damage a combatant dealt itself
    conditions: { hue: 34, saturation: 78 }, //amber: damage their conditions added to someone's roll
    debuffs: { hue: 283, saturation: 48 },   //violet: damage their conditions took off someone's roll
};

const NEUTRAL = "hsl(0, 0%, 45%)";
const HYPOTHETICAL = "hsl(207, 22%, 42%)";
const DEFENCE_COLOURS = {
    resistance: "hsl(205, 55%, 44%)",
    immunity: "hsl(186, 42%, 38%)",
    tempHP: "hsl(158, 42%, 40%)",
};

function tally(map, key, name, amount) {
    if (amount <= 0) return;
    if (!map.has(key)) map.set(key, { key, name: name ?? key, value: 0 });
    map.get(key).value += amount;
}

const byValue = (a, b) => b.value - a.value;

//Assigns each group its own shade ramp once the group is sorted, so the biggest slice is the darkest
function shaded(group, { hue, saturation }, kind, detailFor) {
    const sorted = [...group.values()].sort(byValue);
    const colours = ramp(hue, saturation, sorted.length);
    return sorted.map((slice, i) => ({
        ...slice,
        kind,
        colour: colours[i],
        detail: detailFor(slice),
    }));
}

/*
    `hypothetical` names one counterfactual key to add as a dashed slice, or null for none. One at a
    time by design: the hypotheses are alternative rerunnings of the same rolls, so two of them in
    one pie would count those rolls twice.
*/
export function damageSourceSlices(recapHistory = {}, { hypothetical = null } = {}) {
    const own = new Map();
    const enabled = new Map();
    let neutral = 0;
    let hypotheticalGain = 0;
    let hypotheticalLabel = null;

    allEntries(recapHistory).forEach(entry => {
        let credited = 0;

        Object.values(entry.conditionInstances ?? {}).forEach(impact => {
            const gain = impact.damageGain ?? 0;
            if (gain <= 0) return;
            credited += gain;
            const key = applierKey(impact.appliedBy);
            if (key === null) neutral += gain;
            else tally(enabled, key, impact.appliedBy?.name, gain);
        });

        const actorKey = entry.actorId ?? entry.actorName;
        if (actorKey) tally(own, actorKey, entry.actorName, Math.max(0, (entry.totalDamage ?? 0) - credited));

        const costed = hypothetical ? entryCounterfactualTotals(entry)[hypothetical] : null;
        if (costed) {
            hypotheticalGain += costed.damageGain ?? 0;
            hypotheticalLabel = costed.label;
        }
    });

    const slices = [
        ...shaded(own, HUES.damage, "damage", s => `${s.name} dealt this much themselves, with every condition's share taken out of it.`),
        ...shaded(enabled, HUES.conditions, "conditions", s => `Damage other rolls gained from conditions ${s.name} applied.`),
    ];

    if (neutral > 0) {
        slices.push({
            key: "neutral",
            name: "No recorded source",
            value: neutral,
            kind: "neutral",
            colour: NEUTRAL,
            detail: "Conditions applied by hand, or before the app recorded who applied what. Flanking, aid and cover land here too: they are not modelled as attributable sources yet.",
        });
    }

    if (hypotheticalGain > 0) {
        slices.push({
            key: "hypothetical",
            name: `${hypotheticalLabel} (never happened)`,
            value: hypotheticalGain,
            kind: "hypothetical",
            colour: HYPOTHETICAL,
            detail: "Damage the rolls would have added under a debuff they never faced. It takes up space here to show what one more debuff was worth.",
        });
    }

    return slices;
}

/*
    What never reached anyone's HP. Debuff prevention is read from the per-condition impacts rather
    than from totalDamagePrevented.debuffs, which is the same figure with no applier attached:
    counting both would double it.

    Damage never rolled at all, because slowed or stunned took the action away, cannot appear here.
    Nothing records an action that was not taken.
*/
export function damagePreventedSlices(recapHistory = {}) {
    const defences = { resistance: 0, immunity: 0, tempHP: 0 };
    const byApplier = new Map();
    let neutral = 0;

    allEntries(recapHistory).forEach(entry => {
        const prevented = entry.totalDamagePrevented ?? {};
        Object.keys(defences).forEach(k => { defences[k] += prevented[k] ?? 0; });

        Object.values(entry.conditionInstances ?? {}).forEach(impact => {
            const gain = impact.damageGain ?? 0;
            if (gain >= 0) return;
            const key = applierKey(impact.appliedBy);
            if (key === null) neutral += -gain;
            else tally(byApplier, key, impact.appliedBy?.name, -gain);
        });
    });

    const slices = shaded(byApplier, HUES.debuffs, "debuffs",
        s => `Damage that rolls lost to conditions ${s.name} applied.`);

    const defenceDetail = {
        resistance: "Damage absorbed by the targets' resistances.",
        immunity: "Damage cancelled outright because a target was immune to the type.",
        tempHP: "Damage soaked by temporary hit points instead of real ones.",
    };
    const defenceLabel = { resistance: "Resistance", immunity: "Immunity", tempHP: "Temporary HP" };

    Object.entries(defences).forEach(([key, value]) => {
        if (value <= 0) return;
        slices.push({
            key,
            name: defenceLabel[key],
            value,
            kind: "defence",
            colour: DEFENCE_COLOURS[key],
            detail: defenceDetail[key],
        });
    });

    if (neutral > 0) {
        slices.push({
            key: "neutral",
            name: "No recorded source",
            value: neutral,
            kind: "neutral",
            colour: NEUTRAL,
            detail: "Conditions that reduced damage without a recorded applier.",
        });
    }

    return slices.sort(byValue);
}

export const sliceTotal = (slices = []) => slices.reduce((sum, s) => sum + s.value, 0);
