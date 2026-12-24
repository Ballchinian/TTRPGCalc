import type { Outcome } from "../../data/outcomeDefs.ts";
import type { ConditionEffect } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { Bonuses } from "../resolveActionHelper/statResolution.ts";

export const LOST = "flatCheckFailed";

export interface ChosenAction {
    type: string;
    name: string;
    castRank?: number | null;
}

export type RollKind = "save" | "attack" | "skill";

export interface Degree {
    degree: Outcome | typeof LOST;
    chance: number;
    damage: number;
    conditions: ConditionEffect[];
    spends: string[];
}

export interface TargetDegrees {
    id: string;
    degrees: Degree[];
}

export interface ActionOutcome {
    applied: { actor: Combatant; targets: Combatant[] } | null;
    perTarget: TargetDegrees[];
    area: boolean;
    rolls: RollKind | null;
    cost: number;
    mapAttacks: number;
    consumesOnActor: string[];
    consumesOnTargets: { targetId: string; slug: string }[];
}

export interface OutcomeRequest {
    actor: Combatant;
    targets: Combatant[];
    action: ChosenAction;
}

export type FindOutcome = (request: OutcomeRequest) => ActionOutcome | null;

export type SheetBonuses = Record<string, { offensive?: Bonuses; defensive?: Bonuses }>;
