import type { ActionContext } from "../encounter/commit.ts";
import type { ActionOutcome, Creature, Degree, OutcomeRequest } from "./outcomes.ts";

export interface LedgerEntry {
    on: string;
    amount: number;
}

interface Turn<Someone extends Creature> {
    combatants: Someone[];
    actorId: string;
    round: number;
}

export interface TurnStart<Someone extends Creature = Creature> extends Turn<Someone> {
    turn: number;
    order: string[];
}

export interface TurnEnd<Someone extends Creature = Creature> extends Turn<Someone> {
    ledger: LedgerEntry[];
}

//Methods rather than function properties, so each game's rules can take its own kind of creature
export interface Rules {
    mostEnemies: number;
    mostAttacksPerTurn(creature: Creature): number;
    actionsLeft(creature: Creature): number;
    isOutOfFight(creature: Creature): boolean;
    cannotAttack(creature: Creature): boolean;
    startFight(combatants: Creature[]): Creature[];
    beginTurn(turn: TurnStart): Creature[];
    finishTurn(turn: TurnEnd): Creature[];
    finishRound(combatants: Creature[]): Creature[];
    outcomeOf(request: OutcomeRequest): ActionOutcome | null;
    takeAction(combatants: Creature[], actor: Creature, outcome: ActionOutcome): Creature[];
    landDegree(blank: Creature[], hero: Creature, targetId: string, degree: Degree, context: ActionContext): Creature[];
    landAutomatic(blank: Creature[], hero: Creature, applied: NonNullable<ActionOutcome["applied"]>, context: ActionContext): Creature[];
    heldThroughout(conditions: Degree["conditions"]): string[];
}
