import type { Outcome } from "../../data/outcomeDefs.ts";
import type { Side } from "../../types/condition.ts";

export const LOST = "flatCheckFailed";

export interface Creature {
    id: string;
    name: string;
    side: Side;
    effects: { slug: string; duration?: { type: string } }[];
    spentRiders?: string[];
    stats: { currentHealth?: number; tempHP?: number };
}

export interface ChosenAction {
    type: string;
    name: string;
    castRank?: number | null;
}

export type RollKind = "save" | "attack" | "skill";

export interface Degree<Condition = unknown> {
    degree: Outcome | typeof LOST;
    chance: number;
    damage: number;
    conditions: Condition[];
    spends: string[];
}

export interface TargetDegrees<Condition = unknown> {
    id: string;
    degrees: Degree<Condition>[];
}

export interface ActionOutcome<Someone extends Creature = Creature, Condition = unknown> {
    applied: { actor: Someone; targets: Someone[] } | null;
    perTarget: TargetDegrees<Condition>[];
    area: boolean;
    rolls: RollKind | null;
    cost: number;
}

export interface OutcomeRequest<Someone extends Creature = Creature> {
    actor: Someone;
    targets: Someone[];
    action: ChosenAction;
}
