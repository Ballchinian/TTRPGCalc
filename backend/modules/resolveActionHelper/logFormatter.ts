import { exactAvgOfDice, diceFormat, type Dice } from "../../utility/diceUtils.ts";
import { effectModules } from "../effects/effectModules/effectModules.ts";
import { OUTCOME_KEYS, OUTCOME_LABELS, type Outcome } from "../../data/outcomeDefs.ts";
import type { FaceBand } from "../../utility/successTable.ts";
import type { RollAdjust } from "../actions/fortune.ts";
import type { ActionEffect, DamageModifier } from "../../types/action.ts";
import type { StatChange } from "../../types/combatant.ts";
import type { ActionEntry, DiceMode, RollEntry } from "../../types/resolution.ts";

//One stretch of a log line, with whatever its popover needs
export type LogPart =
    | { type: "text"; text: string }
    | { type: "damage" | "healing"; text: string; tooltip: string }
    | {
        type: "typedDamage"; text: string; value: string; damageType: string; persistent: boolean; suffix: string;
        modifiers: DamageModifier[]; tooltip?: string;
    }
    | { type: "condition"; name: string; suffix: string; description: string };

interface RollSide {
    label: string;
    breakdown: StatChange[];
}

export interface LogLine {
    name: string;
    body: string;
    bodyParts?: LogPart[];
    roll?: { left: RollSide; right: RollSide };
    outcomes?: {
        label: string; chance: number; faces?: FaceBand; summary: string; summaryParts: LogPart[]; applyKey: Outcome;
    }[];
    isChoosePending?: boolean;
    targetId?: string;
}

/*
    One decimal on an estimate, and none on a whole number: rounded to the nearest integer a ~6 could
    be anything from 5.5 to 6.4, which is exactly what an averaged mode is asked to tell apart. A bare
    6 now means 6.0, so the trailing zero is dropped rather than shown.
*/
const fmtAvg = (v: number) => {
    const rounded = Math.round(v * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

/*
    Where an average came from, for the hover: the number on its own gives no way back to the 1d8+4
    behind it, and the doubling a critical hit applied is invisible once it has been done. `applied`
    is the whole number that actually reached the target, named only when it differs, which happens
    on any half (hit points move in whole steps) and under any resistance or weakness; the popover
    lists those separately. multiplierNote says what kind of multiplier this is: avg mode weights the
    dice by how likely each outcome is, so its 1.15 is not the same sort of number as a crit's 2.
*/
const avgTooltip = (number: Dice, multiplier = 1, applied?: number, multiplierNote = "") => {
    const scaled = exactAvgOfDice(number, multiplier);
    const mulStr = multiplier === 1 ? "" : ` *${Math.round(multiplier * 100) / 100}${multiplierNote} = ${fmtAvg(scaled)}`;
    const appliedStr = applied !== undefined && applied !== scaled ? `, ${applied} applied` : "";
    return `${diceFormat(number)} avg ${fmtAvg(exactAvgOfDice(number, 1))}${mulStr}${appliedStr}`;
};

//What avg mode's multiplier is, so the tooltip does not read as a flat damage multiplier
const OUTCOME_WEIGHTED = " across outcomes";

//Returns structured parts: text parts are plain strings, condition parts carry description for popover.
//actorName labels self-targeted conditions (target:"activeActor", e.g. a bravado action granting panache)
//so they don't read as if the struck target gained them.
/*
    Avg mode weighs damage across every degree the roll can reach, so its damage figure needs no
    caveat. A condition is not like that: it is discrete, it comes from the single most likely degree,
    and it is applied whole or not at all. Naming that degree's chance is the difference between a
    reader trusting the number and being misled by it - nothing is 45% prone, but a reader is owed the
    fact that it was a 45% call. Left null in luck (the degree happened) and choose (the user picked).
*/
const effectsParts = (
    effects: ActionEffect[], diceMode: DiceMode, isAttack = true, actorName: string | null = null, branchChance: number | null = null,
): LogPart[] => {
    const branchOdds = branchChance === null ? "" : ` (${branchChance}% chance)`;
    if (!effects?.length) return [{ type: "text", text: isAttack ? "Missed" : "No effect" }];
    return effects.map((e): LogPart | null => {
        if (e.type === "damage") {
            const mult = e.multiplier && e.multiplier !== 1 ? ` *${e.multiplier}` : "";
            if (diceMode === "avg") {
                //Use the exact damage (resistance/weakness-adjusted) when available, fall back to raw avg
                const val = fmtAvg(e._rawDamageExact ?? exactAvgOfDice(e.number, e.avgMultiplier ?? 1));
                const tooltip = avgTooltip(e.number, e.avgMultiplier ?? 1, e._rawDamage, OUTCOME_WEIGHTED);
                if (e.damageType) {
                    return { type: "typedDamage", text: `~${val} (${e.damageType}) dmg`, value: `~${val}`, damageType: e.damageType, persistent: e.category === "persistent", suffix: " dmg", modifiers: e._damageModifiers ?? [], tooltip };
                }
                return { type: "damage", text: `~${val} dmg`, tooltip };
            }
            if (e._diceRolls) {
                const rollSum = e._diceRolls.reduce((s, r) => s + r, 0);
                const bonusSum = (e._bonusRolls ?? []).reduce((s, r) => s + r, 0);
                const mod = e._diceModifier ?? 0;
                const mul = e._diceMultiplier ?? 1;
                const total = Math.max(0, Math.floor((rollSum + bonusSum + mod) * mul));
                const rollStr = `[${e._diceRolls.join(", ")}]`;
                const bonusStr = e._bonusRolls?.length ? ` + [${e._bonusRolls.join(", ")}]` : "";
                const modStr = mod !== 0 ? ` ${mod >= 0 ? "+" : ""}${mod}` : "";
                const mulStr = mul !== 1 ? ` *${mul}` : "";
                const tooltip = `${rollStr}${bonusStr}${modStr}${mulStr} = ${total}`;
                if (e.damageType) {
                    return { type: "typedDamage", text: `${diceFormat(e.number)}${mult} (${e.damageType}) dmg`, value: `${diceFormat(e.number)}${mult}`, damageType: e.damageType, persistent: e.category === "persistent", suffix: " dmg", modifiers: e._damageModifiers ?? [], tooltip };
                }
                return { type: "damage", text: `${diceFormat(e.number)}${mult} dmg`, tooltip };
            }
            if (e.damageType) {
                return { type: "typedDamage", text: `${diceFormat(e.number)}${mult} (${e.damageType}) dmg`, value: `${diceFormat(e.number)}${mult}`, damageType: e.damageType, persistent: e.category === "persistent", suffix: " dmg", modifiers: e._damageModifiers ?? [] };
            }
            return { type: "text", text: `${diceFormat(e.number)}${mult} dmg` };
        }
        if (e.type === "healing") {
            if (diceMode === "avg") return {
                type: "healing",
                text: `~${fmtAvg(e._rawHealingExact ?? exactAvgOfDice(e.number, e.avgMultiplier))} heal`,
                tooltip: avgTooltip(e.number, e.avgMultiplier ?? 1, e._rawHealing, OUTCOME_WEIGHTED),
            };
            const mult = e.multiplier && e.multiplier !== 1 ? ` *${e.multiplier}` : "";
            if (e._diceRolls) {
                const rollSum = e._diceRolls.reduce((s, r) => s + r, 0);
                const bonusSum = (e._bonusRolls ?? []).reduce((s, r) => s + r, 0);
                const mod = e._diceModifier ?? 0;
                const mul = e._diceMultiplier ?? 1;
                const total = Math.max(0, Math.floor((rollSum + bonusSum + mod) * mul));
                const rollStr = `[${e._diceRolls.join(", ")}]`;
                const bonusStr = e._bonusRolls?.length ? ` + [${e._bonusRolls.join(", ")}]` : "";
                const modStr = mod !== 0 ? ` ${mod >= 0 ? "+" : ""}${mod}` : "";
                const mulStr = mul !== 1 ? ` *${mul}` : "";
                const tooltip = `${rollStr}${bonusStr}${modStr}${mulStr} = ${total}`;
                return { type: "healing", text: `${diceFormat(e.number)}${mult} heal`, tooltip };
            }
            return { type: "text", text: `${diceFormat(e.number)}${mult} heal` };
        }
        if (e.type === "addCondition") {
            const level = e.adjustBy && e.adjustBy > 0 ? ` (${e.adjustBy})` : "";
            //Self-buffs (e.g. panache from a bravado action) are gained by the actor, not the target
            const suffix = e.target === "activeActor"
                ? `${level} gained by ${actorName ?? "self"}${branchOdds}`
                : `${level} applied${branchOdds}`;
            return { type: "condition", name: e.condition, suffix, description: effectModules[e.condition.toLowerCase()]?.description ?? `${e.condition} condition` };
        }
        if (e.type === "removeCondition") {
            return { type: "condition", name: e.condition, suffix: ` removed${branchOdds}`, description: effectModules[e.condition.toLowerCase()]?.description ?? `${e.condition} condition` };
        }
        return null;
    }).filter(part => part !== null);
};

const effectsSummary = (
    effects: ActionEffect[], diceMode: DiceMode, isAttack = true, actorName: string | null = null, branchChance: number | null = null,
) => {
    const parts = effectsParts(effects, diceMode, isAttack, actorName, branchChance);
    return parts.map(p => (p.type === "condition" ? `${p.name}${p.suffix}` : p.text)).join(", ") || (isAttack ? "Missed" : "No effect");
};

//Per-outcome summary for the popout: groups conditions, damage, healing in readable form
const outcomeSummary = (effects: ActionEffect[]) => {
    if (!effects?.length) return "-";
    const adds: string[] = [], removes: string[] = [], damages: string[] = [], heals: string[] = [];
    effects.forEach(e => {
        if (e.type === "addCondition") {
            adds.push(e.adjustBy && e.adjustBy > 0 ? `${e.condition} (${e.adjustBy})` : e.condition);
        } else if (e.type === "removeCondition") {
            removes.push(e.condition);
        } else if (e.type === "damage") {
            const avg = e._rawDamageExact ?? exactAvgOfDice(e.number, e.multiplier ?? 1);
            const typeLabel = e.damageType ? ` (${e.damageType})` : "";
            damages.push(`~${fmtAvg(avg)}${typeLabel} dmg`);
        } else if (e.type === "healing") {
            heals.push(`~${fmtAvg(e._rawHealingExact ?? exactAvgOfDice(e.number, e.multiplier ?? 1))} heal`);
        }
    });
    const parts: string[] = [];
    if (adds.length || removes.length) {
        const cp: string[] = [];
        if (adds.length) cp.push(`applies ${adds.join(", ")}`);
        if (removes.length) cp.push(`removes ${removes.join(", ")}`);
        parts.push(`Condition: ${cp.join(", ")}`);
    }
    if (damages.length) parts.push(`Damage: ${damages.join(", ")}`);
    if (heals.length) parts.push(`Heal: ${heals.join(", ")}`);
    return parts.join(". ") || "-";
};

//Spell ranks read as ordinals at the table ("a 3rd-rank fireball"), so the log says it the same way
const RANK_ORDINALS = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
const rankPrefix = (entry: ActionEntry) => (entry.castRank ? `[${RANK_ORDINALS[entry.castRank] ?? entry.castRank}] ` : "");

//Said out loud because it moves the result without moving any number the roll header shows
const incapNote = (entry: RollEntry) => (entry.incapacitated ? "Incapacitation: one degree better for the target. " : "");

//Named in the averaged modes too, where there is no pair of rolls to show for it
const ADJUST_NOTES: Record<RollAdjust, string> = { fortune: "Fortune: two rolls, better kept. ", misfortune: "Misfortune: two rolls, worse kept. " };
const adjustNote = (entry: RollEntry) => (entry.rollAdjust ? ADJUST_NOTES[entry.rollAdjust] : "");

const sign = (v: number) => v >= 0 ? `+${v}` : `${v}`;
const prettyName = (n: string) => n === "toHit" ? "to hit" : n === "spellAttack" ? "spell attack" : n.charAt(0).toUpperCase() + n.slice(1);

//Builds the left/right roll header for display
//reverseOutcome=false: actor rolls modifier vs target's DC (attacks, grapple, trip, etc.)
//reverseOutcome=true: target rolls their modifier vs actor's DC (spell saves)
const buildRollHeader = (entry: RollEntry) => {
    const { name: targetName, targetDC, rollModifier } = entry;

    if (!entry.reverseOutcome) {
        //Actor rolls; show actor's modifier on left, target's DC on right
        const dcLabel = targetDC.name === "ac"
            ? `AC: ${targetDC.value}`
            : `${prettyName(targetDC.name)} DC: ${targetDC.value}`;
        return {
            left: { label: `${entry.activeActorName}\n${prettyName(rollModifier.name)}: ${sign(rollModifier.value)}`, breakdown: rollModifier.breakdown ?? [] },
            right: { label: `${targetName}\n${dcLabel}`, breakdown: targetDC.breakdown ?? [] },
        };
    } else {
        //Target rolls; show actor's DC on left, target's modifier on right
        return {
            left: { label: `${entry.activeActorName}\nDC: ${targetDC.value}`, breakdown: targetDC.breakdown ?? [] },
            right: { label: `${targetName}\n${prettyName(rollModifier.name)}: ${sign(rollModifier.value)}`, breakdown: rollModifier.breakdown ?? [] },
        };
    }
};

//Interleaves ", " text parts between effect parts so BodyParts renders them separated
const withSeparators = (parts: LogPart[]) => parts.flatMap((p, i): LogPart[] => i > 0 ? [{ type: "text", text: ", " }, p] : [p]);

//Flat structured parts for a single outcome's effects - used in the choose mode outcome tree
//Shows avg damage estimates and hoverable condition names with descriptions
const outcomeEffectParts = (effects: ActionEffect[]): LogPart[] => {
    if (!effects?.length) return [{ type: "text", text: "-" }];
    const parts = effects.map((e): LogPart | null => {
        if (e.type === "damage") {
            const val = fmtAvg(e._rawDamageExact ?? exactAvgOfDice(e.number, e.multiplier ?? 1));
            const tooltip = avgTooltip(e.number, e._avgMultiplier ?? e.multiplier ?? 1, e._rawDamage);
            if (e.damageType) {
                return { type: "typedDamage", text: `~${val} (${e.damageType}) dmg`, value: `~${val}`, damageType: e.damageType, persistent: e.category === "persistent", suffix: " dmg", modifiers: e._damageModifiers ?? [], tooltip };
            }
            return { type: "damage", text: `~${val} dmg`, tooltip };
        }
        if (e.type === "healing") return {
            type: "healing",
            text: `~${fmtAvg(e._rawHealingExact ?? exactAvgOfDice(e.number, e.multiplier ?? 1))} heal`,
            tooltip: avgTooltip(e.number, e._avgMultiplier ?? e.multiplier ?? 1, e._rawHealing),
        };
        if (e.type === "addCondition") {
            const suffix = e.adjustBy && e.adjustBy > 0 ? ` (${e.adjustBy}) applied` : ` applied`;
            return { type: "condition", name: e.condition, suffix, description: effectModules[e.condition.toLowerCase()]?.description ?? `${e.condition} condition` };
        }
        if (e.type === "removeCondition") {
            return { type: "condition", name: e.condition, suffix: " removed", description: effectModules[e.condition.toLowerCase()]?.description ?? `${e.condition} condition` };
        }
        return null;
    }).filter(part => part !== null);
    return parts.length > 0 ? withSeparators(parts) : [{ type: "text", text: "-" }];
};

export const logFormatter = (actionInfo: ActionEntry[], diceMode: DiceMode) => {
    const lines: LogLine[] = [];

    for (const entry of actionInfo) {
        if (entry.actionType === "automatic") {
            const displayName = entry.activeActorName ? `${entry.activeActorName} -> ${entry.name}` : entry.name;
            const rank = rankPrefix(entry);
            const autoParts = withSeparators(effectsParts(entry.effects, diceMode, false, entry.activeActorName));
            lines.push({
                name: displayName,
                body: `${rank}${effectsSummary(entry.effects, diceMode, false, entry.activeActorName)}`,
                bodyParts: rank ? [{ type: "text", text: rank }, ...autoParts] : autoParts,
            });
            continue;
        }

        if (entry.actionType === "roll") {
            const roll = buildRollHeader(entry);
            //outcomeKey is from the active actor's POV, flip for saves so the log reads
            //from the defender's POV ("Goblin: Critical Failure" = goblin failed, not attacker crit succeeded)
            //reverseOutcome=true means target rolls (spell saves); fall back to DC name check for legacy entries
            const isSave = entry.reverseOutcome ?? (entry.targetDC?.name !== "ac");

            //Always build the full outcomes breakdown so the log can show all possibilities regardless of mode
            const c = entry.chanceOfOutcome ?? {};
            //Saves: show highest damage first (criticalFailure=max -> criticalSuccess=none); attacks: criticalSuccess first
            const orderedKeys = isSave ? [...OUTCOME_KEYS].reverse() : OUTCOME_KEYS;
            //Keys are already roller's POV so labels need no flip; applyKey is used to look up resolvedOutcomes
            const faces: Partial<Record<Outcome, FaceBand | null>> = entry.outcomeFaces ?? {};
            const outcomes = orderedKeys.map(key => ({
                label: OUTCOME_LABELS[key] ?? key,
                chance: Math.round((c[key] ?? 0) * 100),
                //The d20 faces this degree needs, so a mode with no die still says what the roll turned on
                ...(faces[key] && { faces: faces[key] }),
                summary: outcomeSummary(entry.outcomeEffects?.[key]?.effects ?? []),
                summaryParts: outcomeEffectParts(entry.outcomeEffects?.[key]?.effects ?? []),
                applyKey: key,
            }));

            //For saves the target rolls their own save, for attacks the active actor rolls
            const roller = isSave ? entry.name : entry.activeActorName;

            let body: string;
            let bodyParts: LogPart[] | undefined;
            const rank = `${rankPrefix(entry)}${incapNote(entry)}`;
            if (entry.isChooseMode) {
                body = `${rank}${adjustNote(entry)}Choose your outcome`;
            } else if (diceMode === "luck") {
                //outcomeKey is roller's POV - for saves that's target's POV, labels are correct as-is
                const label = entry.outcomeKey && OUTCOME_LABELS[entry.outcomeKey];
                //Both d20s are named when one was thrown away, or the kept roll reads as an unexplained result
                const rolled = entry.diceRolls && entry.diceRolls.length > 1
                    ? `${entry.diceResult} (${entry.rollAdjust} of ${entry.diceRolls.join(", ")})`
                    : `${entry.diceResult}`;
                const prefix = `${rank}${roller} rolled ${rolled} (${label}). `;
                body = `${prefix}${effectsSummary(entry.effects, diceMode, !isSave, entry.activeActorName)}`;
                bodyParts = [{ type: "text", text: prefix }, ...withSeparators(effectsParts(entry.effects, diceMode, !isSave, entry.activeActorName))];
            } else {
                const label = entry.mostLikelyKey ? OUTCOME_LABELS[entry.mostLikelyKey] : null;
                //The degree avg mode settled on, and how often it is actually the one that happens
                const chance = entry.mostLikelyKey ? c[entry.mostLikelyKey] : undefined;
                const branch = chance === undefined ? null : Math.round(chance * 100);
                const odds = branch === null ? "" : `, ${branch}%`;
                const prefix = label ? `${rank}${adjustNote(entry)}(${label}${odds}). ` : `${rank}${adjustNote(entry)}`;
                body = `${prefix}${effectsSummary(entry.effects, diceMode, !isSave, entry.activeActorName, branch)}`;
                const parts = withSeparators(effectsParts(entry.effects, diceMode, !isSave, entry.activeActorName, branch));
                bodyParts = prefix ? [{ type: "text", text: prefix }, ...parts] : parts;
            }

            //Format: "Leon -> Sam" so actor and target are both visible on the log line
            lines.push({ name: `${entry.activeActorName} -> ${entry.name}`, roll, body, ...(bodyParts && { bodyParts }), outcomes, ...(entry.isChooseMode && { isChoosePending: true, targetId: entry.id }) });
        }
    }

    return {
        lines,
        mainLine: lines.map(l => `${l.name}: ${l.body}`).join("\n"),
    };
};
