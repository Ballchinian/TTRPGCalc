import type { Outcome } from "../data/outcomeDefs.ts";
import type { RollAdjust } from "../modules/actions/fortune.ts";
import type { RoundStreams } from "../modules/encounter/rng.ts";
import type { FaceBand } from "../utility/successTable.ts";
import type { ActionEffect, Outcomes, PreparedAction } from "./action.ts";
import type { StatChange } from "./combatant.ts";
import type { NewId, Side } from "./condition.ts";

export type DiceMode = "luck" | "avg" | "choose";

//Which of an action's outcomes the roller can reach, and how often
export type Chances = Partial<Record<Outcome, number>>;

export type EffectsByOutcome = Partial<Record<Outcome, ActionEffect[]>>;

//A global action goes by its name, anything else as the whole action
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
    resolvedDamage?: number;
    rawDamage?: number;
    rawHealing?: number;
}

export interface AutomaticEntry extends EntryBase {
    actionType: "automatic";
}

//One target of a rolled action. Outcomes are named from the point of view of whoever rolls
export interface RollEntry extends EntryBase {
    actionType: "roll";
    targetDC: RolledStat;
    rollModifier: RolledStat;
    reverseOutcome: boolean;
    basicSave: boolean;
    outcomeFaces?: Record<Outcome, FaceBand | null>;
    chanceOfOutcome?: Chances;
    outcomeEffects?: Outcomes;
    totalAvgMultiplier?: number;
    incapacitated?: boolean;
    outcomeShift?: number;
    rollAdjust?: RollAdjust;
    //Luck
    diceResult?: number;
    diceRolls?: number[];
    outcomeKey?: Outcome;
    avgDamage?: number;
    avgHealing?: number;
    //Averages
    mostLikelyKey?: Outcome;
    //Choose
    isChooseMode?: boolean;
    resolvedOutcomes?: EffectsByOutcome;
}

export type ActionEntry = AutomaticEntry | RollEntry;

//What each outcome would do to one target, for the player to pick from
export interface PendingOutcome {
    id: string;
    side?: Side;
    name: string;
    resolvedOutcomes: EffectsByOutcome;
    chances?: Chances;
}
