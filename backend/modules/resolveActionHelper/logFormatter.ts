import { OUTCOME_KEYS, OUTCOME_LABELS, type Outcome } from "../../data/outcomeDefs.ts";
import { appliedParts, outcomeSummary, plainText, possibleParts, withSeparators, type LogPart } from "./logParts.ts";
import type { FaceBand } from "../../utility/successTable.ts";
import type { RollAdjust } from "../actions/fortune.ts";
import type { StatChange } from "../../types/combatant.ts";
import type { ActionEntry, AutomaticEntry, DiceMode, RolledStat, RollEntry } from "../../types/resolution.ts";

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

type Body = Pick<LogLine, "body" | "bodyParts">;

const RANK_ORDINALS = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
const ADJUST_NOTES: Record<RollAdjust, string> = {
    fortune: "Fortune: two rolls, better kept. ",
    misfortune: "Misfortune: two rolls, worse kept. ",
};
const STAT_LABELS: Record<string, string> = { toHit: "to hit", spellAttack: "spell attack" };

const rankPrefix = ({ castRank }: ActionEntry) => (castRank ? `[${RANK_ORDINALS[castRank] ?? castRank}] ` : "");
const incapacitationNote = (entry: RollEntry) => (entry.incapacitated ? "Incapacitation: one degree better for the target. " : "");
const adjustNote = (entry: RollEntry) => (entry.rollAdjust ? ADJUST_NOTES[entry.rollAdjust] : "");
const chanceIn = (entry: RollEntry, key: Outcome) => Math.round((entry.chanceOfOutcome?.[key] ?? 0) * 100);

const statLabel = (name: string) => STAT_LABELS[name] ?? name.charAt(0).toUpperCase() + name.slice(1);
const signed = ({ name, value }: RolledStat) => `${statLabel(name)}: ${value >= 0 ? "+" : ""}${value}`;

function rollHeader({ activeActorName, name, targetDC, rollModifier, reverseOutcome }: RollEntry): LogLine["roll"] {
    if (reverseOutcome) {
        return {
            left: { label: `${activeActorName}\nDC: ${targetDC.value}`, breakdown: targetDC.breakdown },
            right: { label: `${name}\n${signed(rollModifier)}`, breakdown: rollModifier.breakdown },
        };
    }
    const dcName = targetDC.name === "ac" ? "AC" : `${statLabel(targetDC.name)} DC`;
    return {
        left: { label: `${activeActorName}\n${signed(rollModifier)}`, breakdown: rollModifier.breakdown },
        right: { label: `${name}\n${dcName}: ${targetDC.value}`, breakdown: targetDC.breakdown },
    };
}

//Listed from the most damage down, which for a save starts at the target's critical failure
const everyOutcome = (entry: RollEntry): LogLine["outcomes"] =>
    (entry.reverseOutcome ? [...OUTCOME_KEYS].reverse() : OUTCOME_KEYS).map(key => {
        const effects = entry.outcomeEffects?.[key]?.effects ?? [];
        const parts = possibleParts(effects);
        const faces = entry.outcomeFaces?.[key];
        return {
            label: OUTCOME_LABELS[key],
            chance: chanceIn(entry, key),
            ...(faces && { faces }),
            summary: outcomeSummary(effects),
            summaryParts: parts.length ? withSeparators(parts) : [{ type: "text", text: "-" }],
            applyKey: key,
        };
    });

function bodyOf(entry: ActionEntry, diceMode: DiceMode, prefix: string, chance: number | null = null): Body {
    const nothing = entry.actionType === "roll" && !entry.reverseOutcome ? "Missed" : "No effect";
    const parts: LogPart[] = entry.effects.length
        ? appliedParts(entry.effects, { diceMode, actorName: entry.activeActorName, chance })
        : [{ type: "text", text: nothing }];
    return {
        body: `${prefix}${plainText(parts) || nothing}`,
        bodyParts: prefix ? [{ type: "text", text: prefix }, ...withSeparators(parts)] : withSeparators(parts),
    };
}

function rolledBody(entry: RollEntry, notes: string): Body {
    const { diceRolls = [], diceResult, outcomeKey, rollAdjust } = entry;
    const roller = entry.reverseOutcome ? entry.name : entry.activeActorName;
    const kept = diceRolls.length > 1 ? ` (${rollAdjust} of ${diceRolls.join(", ")})` : "";
    const label = outcomeKey && OUTCOME_LABELS[outcomeKey];
    return bodyOf(entry, "luck", `${notes}${roller} rolled ${diceResult}${kept} (${label}). `);
}

function averagedBody(entry: RollEntry, notes: string): Body {
    const key = entry.mostLikelyKey;
    const prefix = `${notes}${adjustNote(entry)}`;
    if (!key) return bodyOf(entry, "avg", prefix);
    const chance = chanceIn(entry, key);
    return bodyOf(entry, "avg", `${prefix}(${OUTCOME_LABELS[key]}, ${chance}%). `, chance);
}

function rollLine(entry: RollEntry, diceMode: DiceMode): LogLine {
    const line = { name: `${entry.activeActorName} -> ${entry.name}`, roll: rollHeader(entry), outcomes: everyOutcome(entry) };
    const notes = `${rankPrefix(entry)}${incapacitationNote(entry)}`;
    if (entry.isChooseMode) {
        return { ...line, body: `${notes}${adjustNote(entry)}Choose your outcome`, isChoosePending: true, targetId: entry.id };
    }
    return { ...line, ...(diceMode === "luck" ? rolledBody(entry, notes) : averagedBody(entry, notes)) };
}

const automaticLine = (entry: AutomaticEntry, diceMode: DiceMode): LogLine => ({
    name: entry.activeActorName ? `${entry.activeActorName} -> ${entry.name}` : entry.name,
    ...bodyOf(entry, diceMode, rankPrefix(entry)),
});

export const logFormatter = (entries: ActionEntry[], diceMode: DiceMode) => {
    const lines = entries.map(entry => (entry.actionType === "roll" ? rollLine(entry, diceMode) : automaticLine(entry, diceMode)));
    return { lines, mainLine: lines.map(l => `${l.name}: ${l.body}`).join("\n") };
};
