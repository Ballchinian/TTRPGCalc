import { useMemo } from "react";
import { makeCatalog } from "../../../../backend/modules/encounter/catalog.ts";
import { compareWorth } from "../../../../backend/modules/worth/worth.ts";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { useWorthStore, type UsualPicks } from "../../store/worthStore";
import { readBattleSession } from "../../utils/battleSession";
import { attacksFrom, bonusesFrom, readyOption, turnOrder, usualFor, type Game } from "./worthRequest";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Comparison } from "./worthWords";

export type Party = [Combatant, ...Combatant[]];

export interface Sides {
    heroes: Party;
    foes: Party;
}

function useGame(): Game {
    const allItems = useGameDataStore(state => state.allItems);
    const globalActions = useGameDataStore(state => state.globalActions);
    const featureActions = useGameDataStore(state => state.featureActions);
    return useMemo(
        () => ({ session: readBattleSession(), allItems, globalActions, featureActions }),
        [allItems, globalActions, featureActions],
    );
}

export function useComparison({ heroes, foes }: Sides) {
    const game = useGame();
    const initiative = useBattleStore(state => state.initiative);
    const round = useBattleStore(state => state.round) ?? 1;
    const activeActor = useBattleStore(state => state.target.activeActor);
    const { heroId, options, usual: saved, foesOffGuard } = useWorthStore();

    const hero = heroes.find(h => h.id === heroId) ?? heroes.find(h => h.id === activeActor?.id) ?? heroes[0];
    const { order, isRolled } = useMemo(() => turnOrder(heroes, foes, initiative), [heroes, foes, initiative]);
    const usualById = useMemo<UsualPicks>(() => Object.fromEntries([
        ...heroes.map(c => [c.id, usualFor(c, { ...game, saved, opponents: foes })]),
        ...foes.map(c => [c.id, usualFor(c, { ...game, saved, opponents: heroes })]),
    ]), [heroes, foes, saved, game]);

    const combatants = useMemo(() => [...heroes, ...foes], [heroes, foes]);
    const ready = useMemo(() => options.map(o => readyOption(o, combatants, game)), [options, combatants, game]);
    const comparison = useMemo((): Comparison | null => {
        const [a, b] = ready;
        if (!a || !b) return null;
        const { options: [first, second], ...verdict } = compareWorth({
            combatants, order, round, heroId: hero.id, options: [a, b], usual: attacksFrom(usualById), foesOffGuard,
            bonuses: bonusesFrom(game.session, combatants), catalog: makeCatalog(game.allItems),
        });
        return first && second ? { ...verdict, options: [first, second], choices: [a, b] } : null;
    }, [ready, combatants, order, round, hero.id, usualById, foesOffGuard, game]);

    return { game, hero, order, isRolled, usualById, comparison };
}
