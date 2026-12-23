export type DurationType =
    | "manual" | "rounds" | "endOfRound" | "decrement" | "endOfNextTurn" | "startOfNextTurn" | "startOfTargetTurn"
    | "currentTurn" | "flatCheck" | "sustained";

export interface Duration {
    type: DurationType;
    remaining?: number;
    dc?: number;
    actorId?: string;
    actorName?: string;
    appliedRound?: number;
}

export type Side = "hero" | "foe";

export interface Applier {
    id: string;
    name: string;
    side?: Side;
}

export interface ConditionSource {
    instanceId: string;
    appliedBy: Applier | null;
    appliedRound: number | null;
    appliedByAction: string | null;
    origin: string;
    viaCondition?: string;
}

export type NewId = (slug: string) => string;

export interface Provenance {
    actor?: Applier | null;
    round?: number | null;
    actionName?: string | null;
    origin?: string | null;
    newId?: NewId | null;
    castRank?: number | null;
    casterDC?: number | null;
    opponentId?: string | null;
}

export interface AppliedCondition {
    slug: string;
    value: number;
    description?: string;
    duration?: Duration;
    source?: ConditionSource;
    damageType?: string;
    against?: string[];
    counteract?: { rank: number; dc: number | null };
    consumedByIncomingStrike?: boolean;
    endsOnObviousAction?: boolean;
    preRolledAttack?: number;
    _derived?: boolean;
    stillBurning?: number;
}
