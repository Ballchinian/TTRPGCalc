import { Button } from "react-bootstrap";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import CharacterGrid from "./componentsForSimulator/CharacterGrid";
import CharacterSection from "./componentsForSimulator/CharacterSection";
import EmptyBoard from "./componentsForSimulator/EmptyBoard";
import ExpiringConditionsNotification from "./componentsForSimulator/ExpiringConditionsNotification";
import LeftPanel from "./componentsForSimulator/LeftPanel";
import NichePromptPanel from "./componentsForSimulator/NichePromptPanel";
import PersistentCheckNotification from "./componentsForSimulator/PersistentCheckNotification";
import "./BattleSimulator.css";

function CardSizeToggle() {
    const compactCards = useBattleStore(state => state.settings.compactCards);
    const updateSetting = useBattleStore(state => state.updateSetting);
    return (
        <div className="sim-board-toolbar">
            <Button
                variant="outline-secondary" size="sm"
                onClick={() => updateSetting("compactCards", !compactCards)}
                title="Compact cards drop the portrait and the boxes below the conditions, so a six versus six board fits on one screen."
            >
                {compactCards ? "Full cards" : "Compact cards"}
            </Button>
        </div>
    );
}

function BattleSimulator() {
    const addHero = useBattleStore(state => state.addHero);
    const addFoe = useBattleStore(state => state.addFoe);
    const isEmpty = useBattleStore(state => (state.parties.heroes.length + state.parties.foes.length) === 0);
    const characterList = useGameDataStore(state => state.characterList);

    return (
        <div className="sim-layout">
            <ExpiringConditionsNotification />
            <PersistentCheckNotification />
            <NichePromptPanel />
            <LeftPanel />
            <div className="sim-board d-flex flex-column align-items-center">
                {isEmpty ? <EmptyBoard /> : <CardSizeToggle />}
                <CharacterSection label="Heroes" buttonLabel="Add Hero" color="success" characterList={characterList} onAdd={addHero} />
                <CharacterGrid side="hero" />
                <CharacterSection label="Foes" buttonLabel="Add Foe" color="danger" characterList={characterList} onAdd={addFoe} />
                <CharacterGrid side="foe" />
            </div>
        </div>
    );
}

export default BattleSimulator;
