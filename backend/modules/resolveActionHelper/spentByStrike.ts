import { spendsFromEffects } from "../classFeatures/classFeatureResolution.ts";
import type { Outcome } from "../../data/outcomeDefs.ts";
import type { PreparedAction } from "../../types/action.ts";
import type { ActionEntry } from "../../types/resolution.ts";
import type { Board } from "./applyEntry.ts";

const HIT_OUTCOMES = new Set<Outcome | undefined>(["success", "criticalSuccess"]);

//Conditions that buy one Strike end hit or miss, while once-per-turn riders are spent only by a hit
export function spendOnStrike(board: Board, prepared: PreparedAction | null, entries: ActionEntry[]): void {
    const consumed = prepared?.consumesConditions ?? [];
    const spent = entries.flatMap(entry => (entry.actionType === "roll" && HIT_OUTCOMES.has(entry.outcomeKey ?? entry.mostLikelyKey)
        ? spendsFromEffects(entry.effects)
        : []));
    board.actor = {
        ...board.actor,
        effects: (board.actor.effects ?? []).filter(e => !consumed.includes(e.slug)),
        ...(spent.length > 0 && { spentRiders: [...new Set([...(board.actor.spentRiders ?? []), ...spent])] }),
    };

    for (const { targetId, slug } of prepared?.consumesTargetConditions ?? []) {
        const char = board.targets[targetId];
        if (char) board.targets[targetId] = { ...char, effects: (char.effects ?? []).filter(e => e.slug !== slug) };
    }
}
