import { useBattleStore } from "../../store/battleStore";
import { WhereFightersComeFrom } from "../Fighters/AddFighter";
import CharacterSection from "./componentsForSimulator/CharacterSection";
import EmptyBoard from "./componentsForSimulator/EmptyBoard";
import ExpiringConditionsNotification from "./componentsForSimulator/ExpiringConditionsNotification";
import LeftPanel from "./componentsForSimulator/LeftPanel";
import NichePromptPanel from "./componentsForSimulator/NichePromptPanel";
import PersistentCheckNotification from "./componentsForSimulator/PersistentCheckNotification";
import "./BattleSimulator.css";

function BattleSimulator() {
    const isEmpty = useBattleStore(state => (state.parties.heroes.length + state.parties.foes.length) === 0);

    return (
        <div className="sim-layout">
            <ExpiringConditionsNotification />
            <PersistentCheckNotification />
            <NichePromptPanel />
            <LeftPanel />
            <div className="sim-board d-flex flex-column align-items-center">
                {isEmpty && <EmptyBoard />}
                <WhereFightersComeFrom />
                <CharacterSection side="hero" />
                <CharacterSection side="foe" />
            </div>
        </div>
    );
}

export default BattleSimulator;
