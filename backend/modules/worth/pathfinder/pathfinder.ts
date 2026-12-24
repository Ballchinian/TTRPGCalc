import { actionsLeft, isOutOfFight } from "../../encounter/legality.ts";
import { makeOutcomes, type SheetBonuses } from "./findOutcome.ts";
import { heldThroughout, landAutomatic, landDegree } from "./landing.ts";
import { beginTurn, cannotAttack, finishRound, finishTurn, startFight, takeAction } from "./turns.ts";
import type { HouseRules } from "../../../data/houseRules.ts";
import type { Catalog } from "../../encounter/catalog.ts";
import type { Combatant } from "../../../types/combatant.ts";
import type { Rules } from "../rules.ts";

interface PathfinderFight {
    catalog: Catalog;
    bonuses?: SheetBonuses;
    foesOffGuard?: boolean;
    houseRules?: HouseRules;
}

export const pathfinder = ({ catalog, bonuses, foesOffGuard = false, houseRules }: PathfinderFight): Rules => ({
    //GM Core: a moderate encounter's budget buys at most eight of the weakest creatures
    mostEnemies: 8,
    mostAttacksPerTurn: () => 3,
    startFight: (combatants: Combatant[]) => startFight(combatants, foesOffGuard),
    outcomeOf: makeOutcomes({ catalog, bonuses, houseRules }),
    actionsLeft: (creature: Combatant) => actionsLeft(creature),
    beginTurn,
    cannotAttack,
    finishRound,
    finishTurn,
    heldThroughout,
    isOutOfFight: (creature: Combatant) => isOutOfFight(creature),
    landAutomatic,
    landDegree,
    takeAction,
});
