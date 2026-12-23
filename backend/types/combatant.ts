import type { ResourcePool } from "../utility/resources.ts";
import type { ClassOption } from "./classFeature.ts";
import type { AppliedCondition, Side } from "./condition.ts";
import type { CombatStats } from "./stats.ts";

export interface DamageAdjustment {
    damageType: string;
    value: number;
}

export interface StatChange {
    source: string;
    valueChange: number;
    type?: string;
}

export interface Defences {
    resistances?: DamageAdjustment[];
    weaknesses?: DamageAdjustment[];
    immunities?: string[];
}

export interface Combatant extends Defences {
    id: string;
    sourceID: string;
    baseName?: string;
    name: string;
    level: number;
    image?: string | null;
    side: Side;
    //Where the creature stands in a comparison, so two arms can share dice
    slotId?: string;
    effects: AppliedCondition[];
    offGuardSources: string[];
    mapAttacks: number;
    spentRiders: string[];
    turnEndedRound: number | null;
    critSpec: boolean;
    actionsRemaining: boolean[];
    stats: CombatStats;
    classOption: ClassOption | null;
    resources?: ResourcePool | null;
    //What each condition and bonus moved, kept only while an action resolves
    _breakdown?: Record<string, StatChange[]>;
}
