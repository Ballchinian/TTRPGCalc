import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";

const byName = (items, name) => items?.find(item => item.name === name) ?? null;

export function useSelectedAction() {
    const { selected: name, selectedType: type, targetType } = useBattleStore(state => state.action);
    const actor = useBattleStore(state => state.getCharByRef(state.target.activeActor));
    const { allItems, globalActions, featureActions, getActionTraits } = useGameDataStore();

    const weapon = type === "weapon" ? byName(allItems.weapons, name) : null;
    const spell = type === "spell" ? byName(allItems.spells, name) : null;
    const definition = { weapon, spell }[type] ?? globalActions[name] ?? featureActions[name];
    const { mapPenalty, countsAsAttack } = getActionTraits(name);

    return {
        name, type, targetType, actor, weapon, spell, mapPenalty,
        traits: (definition?.traits ?? []).map(t => t.name ?? t),
        countsAsAttack: type === "weapon" || countsAsAttack,
        isReaction: featureActions[name]?.actionCost === "reaction",
    };
}
