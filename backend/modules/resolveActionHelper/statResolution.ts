import { effectModules } from "../effects/effectModules/effectModules.ts";
import STAT_EXPANSIONS from "../effects/statExpansions.ts";
import { addToStat } from "../../utility/statAccess.ts";
import type { Combatant, StatChange } from "../../types/combatant.ts";
import type { CombatStats } from "../../types/stats.ts";

//Bonuses typed in by hand, by bonus type
type BonusTypes = Record<string, number>;

interface AttackBonuses {
    attack?: BonusTypes;
    damage?: BonusTypes;
}

//By stat, except that "weapon" and "dc" split theirs into attack and damage
export type Bonuses = Record<string, BonusTypes | AttackBonuses>;

interface TypedBonus {
    add: number;
    subtract: number;
    addSource: string | null;
    subtractSource: string | null;
}

//Builds { statName: { bonusType: { add, subtract, addSource, subtractSource } } },
//then flattens to { statName: { add, subtract } }
//Also builds a breakdown map { statName: [{ source, valueChange }] } for tooltip display
const resolveEffects = (character: Combatant, newBonuses: Record<string, BonusTypes>, opponentId: string | null) => {
    const statBonusMap: Record<string, Record<string, TypedBonus>> = {};

    //From manual bonuses entered on the frontend
    Object.entries(newBonuses).forEach(([statName, bonusTypes]) => {
        statBonusMap[statName] = Object.fromEntries(Object.entries(bonusTypes).map(([bonusType, value]) => [bonusType, {
            add: Math.max(0, value),
            subtract: Math.max(0, -value),
            addSource: value > 0 ? `${bonusType} bonus` : null,
            subtractSource: value < 0 ? `${bonusType} penalty` : null,
        }]));
    });

    //Apply effects, keeping highest add and highest subtract per bonusType (same type doesn't stack)
    for (const effect of character.effects || []) {
        const mod = effectModules[effect.slug?.toLowerCase()];
        /*
            A module usually has one modifier, but not always: encumbered takes a status penalty off
            Dexterity-based rolls and a different one off Speed, and the two amounts have nothing to
            do with each other. `statModifiers` is that list; `statModifier` is the single-entry form.
        */
        const statModifiers = mod?.statModifiers ?? (mod?.statModifier ? [mod.statModifier] : []);
        if (statModifiers.length === 0) continue;
        //A one-sided condition (Feint's off-guard) only counts against the creature it names
        if (effect.against && !(opponentId && effect.against.includes(opponentId))) continue;

        for (const statModifier of statModifiers) {
            //Expand any shorthand keys (e.g. "checks", "dexDcs") to real stat names
            const affectedStats = [...new Set(
                statModifier.affectedStats.flatMap(key => STAT_EXPANSIONS[key] ?? [key])
            )];
            const { bonusType, operation } = statModifier;
            //fixedValue overrides effect.value so binary conditions (maxLevel:1) can still apply a value != 1
            const number = statModifier.fixedValue ?? effect.value;

            affectedStats.forEach(statName => {
                //Some stats need more than the stored value to be reached at all (lesser cover is AC only)
                if (number < (statModifier.minValueForStat?.[statName] ?? 0)) return;
                statBonusMap[statName] ??= {};
                const entry = statBonusMap[statName][bonusType] ??= { add: 0, subtract: 0, addSource: null, subtractSource: null };
                if (operation === "add" && number > entry.add) { entry.add = number; entry.addSource = effect.slug; }
                else if (operation === "subtract" && number > entry.subtract) { entry.subtract = number; entry.subtractSource = effect.slug; }
            });
        }
    }

    //Flatten, different bonusTypes stack, so sum across them per statName
    const result: Record<string, { add: number; subtract: number }> = {};
    const breakdown: Record<string, StatChange[]> = {};
    Object.entries(statBonusMap).forEach(([statName, bonusTypes]) => {
        const total = { add: 0, subtract: 0 };
        const breakdownEntry: StatChange[] = [];
        Object.entries(bonusTypes).forEach(([bonusType, { add, subtract, addSource, subtractSource }]) => {
            total.add += add;
            total.subtract += subtract;
            if (add > 0 && addSource) breakdownEntry.push({ source: addSource, valueChange: add, type: bonusType });
            if (subtract > 0 && subtractSource) breakdownEntry.push({ source: subtractSource, valueChange: -subtract, type: bonusType });
        });
        result[statName] = total;
        if (breakdownEntry.length) breakdown[statName] = breakdownEntry;
    });

    return { result, breakdown };
};

//Flatten nested offensive bonus structure into stat-keyed bonus objects
//weapon.attack applies to both strHit and dexHit (generic weapon bonus)
//dc.attack applies to the dc stat (spell attack modifier bonus)
function destructureOffensiveBonuses(bonuses: Bonuses): Record<string, BonusTypes> {
    const { weapon, dc }: Record<string, AttackBonuses | undefined> = bonuses;
    const flat = { ...bonuses } as Record<string, BonusTypes>;
    if (weapon?.attack) {
        flat.strHit = { ...flat.strHit, ...weapon.attack };
        flat.dexHit = { ...flat.dexHit, ...weapon.attack };
        delete flat.weapon;
    }
    if (dc?.attack) {
        //Only spread numeric bonus types; dc.damage is a nested object and must not enter the flat map
        const { attack, damage: _discardedDamage, ...rest } = dc;
        flat.dc = { ...rest, ...attack };
    }
    return flat;
}

/*
    opponentId is the creature on the other side of this action: the attacker when adjusting a
    target, the target when adjusting the attacker. One-sided conditions are read against it, and
    without one they apply to nobody, because a condition held against a named creature is not a
    condition held against the room.
*/
export default function applyStatChanges(bonuses: Bonuses, character: Combatant, opponentId: string | null = null): Combatant {
    const { result, breakdown } = resolveEffects(character, destructureOffensiveBonuses(bonuses), opponentId);
    //Clone the namespaced groups so deltas don't mutate the original character's stats
    const src = character.stats ?? {};
    const stats: CombatStats = {
        ...src,
        attributes: { ...(src.attributes ?? {}) },
        saves: { ...(src.saves ?? {}) },
        skills: { ...(src.skills ?? {}) },
    };

    for (const [statName, { add, subtract }] of Object.entries(result)) {
        addToStat(stats, statName, add - subtract);
    }

    return { ...character, stats, _breakdown: breakdown };
}
