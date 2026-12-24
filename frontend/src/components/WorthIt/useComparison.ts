import { useMemo } from "react";
import { makeCatalog } from "../../../../backend/modules/encounter/catalog.ts";
import { whatFlips } from "../../../../backend/modules/worth/flips.ts";
import { pathfinder } from "../../../../backend/modules/worth/pathfinder/pathfinder.ts";
import { compareWorth } from "../../../../backend/modules/worth/worth.ts";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { useWorthStore, type UsualPicks } from "../../store/worthStore";
import { useBattleSession } from "../../utils/battleSession";
import { actionsFor, attacksFrom, bonusesFrom, readyOption, turnOrder, usualFor, type Game } from "./worthRequest";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Comparison } from "./worthWords";

export type Party = [Combatant, ...Combatant[]];

export interface Sides {
    heroes: Party;
    foes: Party;
}

function useGame(): Game {
    const session = useBattleSession();
    const allItems = useGameDataStore(state => state.allItems);
    const globalActions = useGameDataStore(state => state.globalActions);
    const featureActions = useGameDataStore(state => state.featureActions);
    return useMemo(
        () => ({ session, allItems, globalActions, featureActions }),
        [session, allItems, globalActions, featureActions],
    );
}

export function useComparison({ heroes, foes }: Sides) {
    const game = useGame();
    const initiative = useBattleStore(state => state.initiative);
    const round = useBattleStore(state => state.round) ?? 1;
    const activeActor = useBattleStore(state => state.target.activeActor);
    const { heroId, options: picked, usual: saved, foesOffGuard } = useWorthStore();

    const hero = heroes.find(h => h.id === heroId) ?? heroes.find(h => h.id === activeActor?.id) ?? heroes[0];
    const actions = useMemo(() => actionsFor(hero, game), [hero, game]);
    const options = useMemo(
        () => picked.map(o => (actions.some(a => a.type === o?.type && a.name === o.name) ? o : null)),
        [picked, actions],
    );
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
        const fight = {
            rules: pathfinder({ catalog: makeCatalog(game.allItems), bonuses: bonusesFrom(game.session, combatants), foesOffGuard }),
            combatants, order, round, heroId: hero.id, options: [a, b], usual: attacksFrom(usualById),
        };
        const { options: [first, second], ...verdict } = compareWorth(fight);
        return first && second ? { ...verdict, options: [first, second], choices: [a, b], flips: whatFlips(fight) } : null;
    }, [ready, combatants, order, round, hero.id, usualById, foesOffGuard, game]);

    return { game, hero, actions, options, order, isRolled, usualById, comparison };
}
