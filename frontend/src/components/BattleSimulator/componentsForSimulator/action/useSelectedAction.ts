import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore, type SavedAction } from "../../../../store/gameDataStore";
import type { Trait } from "../../../../../../backend/types/action.ts";

export type SelectedAction = ReturnType<typeof useSelectedAction>;

const byName = (items: SavedAction[] | undefined, name: string) => items?.find(item => item.name === name) ?? null;

export function useSelectedAction() {
    const { selected: name, selectedType: type, targetType } = useBattleStore(state => state.action);
    const actor = useBattleStore(state => state.getCharByRef(state.target.activeActor));
    const { allItems, globalActions, featureActions, getActionTraits } = useGameDataStore();

    const weapon = type === "weapon" ? byName(allItems.weapons, name) : null;
    const spell = type === "spell" ? byName(allItems.spells, name) : null;
    const definition = weapon ?? spell ?? globalActions[name] ?? featureActions[name];
    const traits: (Trait | string)[] = definition?.traits ?? [];
    const { mapPenalty, countsAsAttack } = getActionTraits(name);

    return {
        name, type, targetType, actor, weapon, spell, mapPenalty,
        traits: traits.map(t => (typeof t === "string" ? t : t.name)),
        countsAsAttack: type === "weapon" || countsAsAttack,
        isReaction: featureActions[name]?.actionCost === "reaction",
    };
}
