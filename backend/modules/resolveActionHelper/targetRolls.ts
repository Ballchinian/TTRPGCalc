import { getStat } from "../../utility/statAccess.ts";
import type { TraitProfile } from "../actions/traitModules/traitModules.ts";
import type { Check, CheckStat, PreparedAction } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { RolledStat } from "../../types/resolution.ts";

//Both sides of one target's roll, before anything is rolled
export interface TargetRoll {
    target: Combatant;
    targetDC: RolledStat;
    rollModifier: RolledStat;
}

interface Rolling {
    action: PreparedAction;
    check: Check;
    isSave: boolean;
    profile: TraitProfile;
}

const FULL_DC_STATS = new Set<string>(["ac", "dc"]);
const ATTACK_STATS = new Set<string>(["strHit", "dexHit"]);
const MODIFIER_TO_DC = 10;
const RANGE_INCREMENT_PENALTY = 2;

//PF2e: no shot reaches past its sixth range increment
export const MAX_RANGE_INCREMENTS = 6;

//A sheet saved with the field left empty can hold NaN, which every comparison would call a success
function finiteStat(char: Combatant, stat: string): number {
    const value = getStat(char.stats, stat) ?? 0;
    return Number.isFinite(value) ? value : 0;
}

const breakdownOf = (char: Combatant, stat: string) => char._breakdown?.[stat] ?? [];

const difficultyFrom = (char: Combatant, stat: CheckStat): RolledStat => ({
    name: stat,
    value: finiteStat(char, stat) + (FULL_DC_STATS.has(stat) ? 0 : MODIFIER_TO_DC),
    breakdown: breakdownOf(char, stat),
});

const saveModifier = (char: Combatant, stat: CheckStat): RolledStat =>
    ({ name: stat, value: finiteStat(char, stat), breakdown: breakdownOf(char, stat) });

function skillOrWeaponModifier(actor: Combatant, { action, check, profile }: Rolling): RolledStat {
    const stat = check.actorStat === "toHit" ? "strHit" : check.actorStat;
    let value = finiteStat(actor, stat);
    if (stat === "strHit" && profile.ranged) value = getStat(actor.stats, "dexHit") ?? value;
    else if (stat === "strHit" && profile.finesse) value = Math.max(value, getStat(actor.stats, "dexHit") ?? 0);

    const substitute = action.attackStatOverride;
    if (substitute && ATTACK_STATS.has(stat)) {
        const substituted = getStat(actor.stats, substitute) ?? 0;
        if (substituted > value) return { name: substitute, value: substituted, breakdown: breakdownOf(actor, substitute) };
    }
    return { name: stat, value, breakdown: breakdownOf(actor, stat) };
}

//No sheet stores a spell attack, so it is the DC's modifier with whatever changes attack rolls alone added on
function spellAttackModifier(actor: Combatant): RolledStat {
    const changes = breakdownOf(actor, "spellAttack");
    return {
        name: "spellAttack",
        value: changes.reduce((sum, { valueChange }) => sum + valueChange, (getStat(actor.stats, "dc") ?? 0) - MODIFIER_TO_DC),
        breakdown: [...breakdownOf(actor, "dc"), ...changes],
    };
}

function attackModifier(actor: Combatant, rolling: Rolling): RolledStat {
    const { action, check } = rolling;
    //Spells saved before spellAttack existed still name toHit
    const isSpellAttack = check.targetStat === "ac" && (action.category === "spell" || check.actorStat === "spellAttack");
    const modifier = isSpellAttack ? spellAttackModifier(actor) : skillOrWeaponModifier(actor, rolling);
    const potency = action.category === "weapon" ? action.potency || 0 : 0;
    if (!potency) return modifier;
    return {
        ...modifier,
        value: modifier.value + potency,
        breakdown: [...modifier.breakdown, { source: "Potency rune", valueChange: potency }],
    };
}

const penalise = (stat: RolledStat, source: string, penalty: number): RolledStat =>
    ({ ...stat, value: stat.value - penalty, breakdown: [...stat.breakdown, { source, valueChange: -penalty }] });

function attackPenalties({ mapAttacks = 0 }: Combatant, { action, profile }: Rolling) {
    const increment = Math.max(1, Math.min(MAX_RANGE_INCREMENTS, Math.trunc(action.rangeIncrement ?? 1)));
    const beyondFirst = profile.ranged || profile.thrown ? increment - 1 : 0;
    return [
        { source: `Range (increment ${increment})`, penalty: RANGE_INCREMENT_PENALTY * beyondFirst },
        { source: "MAP", penalty: profile.countsAsAttack ? mapAttacks * profile.mapPenalty : 0 },
    ].filter(({ penalty }) => penalty > 0);
}

export function targetRolls(actor: Combatant, targets: Combatant[], rolling: Rolling): TargetRoll[] {
    const { check, isSave } = rolling;
    const penalties = attackPenalties(actor, rolling);
    const penalised = (stat: RolledStat) => penalties.reduce((sum, { source, penalty }) => penalise(sum, source, penalty), stat);
    return targets.map(target => (isSave
        ? {
            target,
            targetDC: penalised(difficultyFrom(actor, check.actorStat)),
            rollModifier: saveModifier(target, check.targetStat),
        }
        : {
            target,
            targetDC: difficultyFrom(target, check.targetStat),
            rollModifier: penalised(attackModifier(actor, rolling)),
        }));
}
