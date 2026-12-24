import { Button } from "react-bootstrap";
import { getFeatureActions } from "../../../../data/classFeatures";
import { useHotkey } from "../../../../hooks/useHotkey";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import { useBattleSession } from "../../../../utils/battleSession";
import SearchbarToggle from "../../../utility/searchbarToggle";
import { actionLoadout } from "./actionLoadout";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";

interface ActionSearchProps {
    actor: Combatant | null;
    onSelect: () => void;
}

function typeOf(name: string, loadout: ReturnType<typeof actionLoadout>) {
    if (loadout.weapons.includes(name)) return "weapon";
    return loadout.spells.includes(name) ? "spell" : "global_action";
}

function ActionSearch({ actor, onSelect }: ActionSearchProps) {
    const choosing = useBattleStore(state => state.action.choosing);
    const setChoosing = useBattleStore(state => state.setChoosingAction);
    const setSelectedAction = useBattleStore(state => state.setSelectedAction);
    const { globalActionNames, globalActions, featureActions, spellData } = useGameDataStore();
    const loadout = actionLoadout(useBattleSession(), actor?.sourceID);
    useHotkey("a", () => setChoosing(true), !choosing);

    if (!choosing) {
        return (
            <Button variant="outline-info" className="w-100 mb-3" onClick={() => setChoosing(true)} title="Shortcut: A">
                Select Action
            </Button>
        );
    }

    const classActions = getFeatureActions(actor?.classOption).filter(name => featureActions[name]);
    const select = (name: string) => {
        const definitions = [globalActions[name], featureActions[name], spellData.find(s => s.name === name)];
        const targetType = definitions.find(d => d?.targetType)?.targetType ?? "single";
        setSelectedAction(name, targetType, typeOf(name, loadout));
        setChoosing(false);
        onSelect();
    };
    return (
        <SearchbarToggle
            placeholder="Search actions..."
            list={[...new Set([...loadout.weapons, ...loadout.spells, ...globalActionNames, ...classActions])]}
            onSelect={select}
            onBlur={() => setChoosing(false)}
        />
    );
}

export default ActionSearch;
