import { useMemo } from "react";
import { byId } from "../../../../../backend/modules/worth/creatures.ts";
import { dnd } from "../../../../../backend/modules/worth/dnd/dnd.ts";
import { useDndStore } from "../../../store/dndStore";
import { useHouseRulesStore } from "../../../store/houseRulesStore";
import { compareWithFlips } from "../compareWithFlips";
import { attacksFrom } from "../worthRequest";
import { actionsFor, foeParty, heroParty, usualFor, withinReach } from "./dndRequest";
import type { UsualPicks } from "../../../store/worthStore";

export function useDndComparison() {
    const { heroId, foes: picked, options: chosen, usual: saved } = useDndStore();
    const houseRules = useHouseRulesStore(state => state.rules.dnd);
    const sides = useMemo(() => ({ heroes: heroParty, foes: foeParty(picked) }), [picked]);
    const hero = byId(heroParty, heroId);
    const options = useMemo(() => chosen.map(option => option && withinReach(option, sides)), [chosen, sides]);
    const usualById = useMemo<UsualPicks>(() => Object.fromEntries([
        ...sides.heroes.map(c => [c.id, usualFor(c, sides.foes, saved)]),
        ...sides.foes.map(c => [c.id, usualFor(c, sides.heroes, saved)]),
    ]), [sides, saved]);
    const combatants = useMemo(() => [...sides.heroes, ...sides.foes], [sides]);
    const order = useMemo(() => combatants.map(c => c.id), [combatants]);

    const comparison = useMemo(
        () => compareWithFlips({ rules: dnd(houseRules), combatants, order, heroId, usual: attacksFrom(usualById) }, options.map(o => (o?.targetIds.length ? o : null))),
        [combatants, order, heroId, usualById, options, houseRules],
    );
    return { sides, hero, actions: actionsFor(hero), options, usualById, order, comparison };
}
