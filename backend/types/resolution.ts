import type { HouseRules } from "../data/houseRules.ts";
import type { Outcome } from "../data/outcomeDefs.ts";
import type { RollAdjust } from "../modules/actions/fortune.ts";
import type { RoundStreams } from "../modules/encounter/rng.ts";
import type { FaceBand } from "../utility/successTable.ts";
import type { ActionEffect, Outcomes, PreparedAction } from "./action.ts";
import type { StatChange } from "./combatant.ts";
import type { NewId, Side } from "./condition.ts";

export type DiceMode = "luck" | "avg" | "choose";

export type Chances = Partial<Record<Outcome, number>>;

export type EffectsByOutcome = Partial<Record<Outcome, ActionEffect[]>>;

export interface ResolvableAction {
    actionData: string | PreparedAction;
    actionType?: string;
    castRank?: number;
}

export interface ResolveOptions {
    lite?: boolean;
    round?: number | null;
    actionName?: string | null;
    rng?: RoundStreams | null;
    newId?: NewId | null;
    houseRules?: HouseRules;
}

export interface RolledStat {
    name: string;
    value: number;
    breakdown: StatChange[];
}

interface EntryBase {
    id: string;
    name: string;
    effects: ActionEffect[];
    activeActorName: string;
    actionName: string;
    castRank?: number;
    fromSpell?: boolean;
}

export interface AutomaticEntry extends EntryBase {
    actionType: "automatic";
}

export interface RollEntry extends EntryBase {
    actionType: "roll";
    targetDC: RolledStat;
    rollModifier: RolledStat;
    reverseOutcome: boolean;
    outcomeFaces?: Record<Outcome, FaceBand | null>;
    chanceOfOutcome?: Chances;
    outcomeEffects?: Outcomes;
    totalAvgMultiplier?: number;
    incapacitated?: boolean;
    rollAdjust?: RollAdjust;
    diceResult?: number;
    diceRolls?: number[];
    outcomeKey?: Outcome;
    mostLikelyKey?: Outcome;
    isChooseMode?: boolean;
    resolvedOutcomes?: EffectsByOutcome;
}

export type ActionEntry = AutomaticEntry | RollEntry;

export interface PendingOutcome {
    id: string;
    side?: Side;
    name: string;
    resolvedOutcomes: EffectsByOutcome;
    chances?: Chances;
}
