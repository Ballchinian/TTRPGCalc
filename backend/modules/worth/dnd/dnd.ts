import { outcomeOf } from "./findOutcome.ts";
import { attacksLeft, beginTurn, finishTurn, landAutomatic, landDegree, takeAction } from "./turns.ts";
import type { DndCreature } from "./creature.ts";
import type { Rules } from "../rules.ts";

export const dnd = (): Rules => ({
    //SRD 5.2.1: more than two creatures per character needs care, and the ready-made party has three
    mostEnemies: 6,
    mostAttacksPerTurn: (creature: DndCreature) => creature.attacksPerTurn,
    actionsLeft: attacksLeft,
    isOutOfFight: ({ stats }) => (stats.currentHealth ?? 0) <= 0,
    cannotAttack: () => false,
    startFight: combatants => combatants,
    finishRound: combatants => combatants,
    heldThroughout: () => [],
    beginTurn,
    finishTurn,
    landAutomatic,
    landDegree,
    outcomeOf,
    takeAction,
});
