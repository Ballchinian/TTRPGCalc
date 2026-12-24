import { actionsLeft, isOutOfFight } from "../../encounter/legality.ts";
import { makeOutcomes } from "./findOutcome.ts";
import { heldThroughout, landAutomatic, landDegree } from "./landing.ts";
import { beginTurn, cannotAttack, finishRound, finishTurn, startFight, takeAction } from "./turns.ts";

export const pathfinder = {
    //GM Core: a moderate encounter's budget buys at most eight of the weakest creatures
    mostEnemies: 8,
    mostAttacksPerTurn: 3,
    actionsLeft,
    beginTurn,
    cannotAttack,
    finishRound,
    finishTurn,
    heldThroughout,
    isOutOfFight,
    landAutomatic,
    landDegree,
    makeOutcomes,
    startFight,
    takeAction,
};
