import { useState } from "react";
import { Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useHotkey } from "../../../hooks/useHotkey";
import { useBattleStore } from "../../../store/battleStore";
import { useRewindStore } from "../../../store/rewindStore";
import ActionPanel from "./ActionPanel";
import CombatLog from "./CombatLog";
import InitiativeTracker from "./InitiativeTracker";
import ResetBattleButton from "./ResetBattleButton";
import RewindPanel from "./RewindPanel";
import SelectionButtons from "./SelectionButtons";
import SettingsModal from "./SettingsModal";

const WORTH_PATH = "/battle-calculator/battle-simulator/worth-it";

function EndRoundButton() {
    const round = useBattleStore(state => state.round) ?? 1;
    const outcomePending = useBattleStore(state => !!state.pendingAction);
    const endRound = () => {
        useRewindStore.getState().capture(`End of round ${round}`);
        useBattleStore.getState().endRound();
    };
    useHotkey("e", endRound, !outcomePending);

    return (
        <Button variant="outline-light" className="mb-2" onClick={endRound} disabled={outcomePending} title="Shortcut: E">
            Round {round}: End Round
        </Button>
    );
}

function LeftPanel() {
    const navigate = useNavigate();
    const [showSettings, setShowSettings] = useState(false);

    return (
        <div className="sim-sidebar">
            <SettingsModal show={showSettings} onHide={() => setShowSettings(false)} />
            <div className="sim-sidebar-grid">
                <div className="d-flex flex-column">
                    <EndRoundButton />
                    <Button variant="secondary" className="mb-2" onClick={() => navigate(WORTH_PATH)}>
                        ↪ Is it worth it?
                    </Button>
                    <RewindPanel />
                    <Button variant="outline-light" className="mb-2" onClick={() => setShowSettings(true)}>⚙ Settings</Button>
                    <ResetBattleButton />
                    <SelectionButtons />
                </div>
                <InitiativeTracker />
                <ActionPanel />
                <CombatLog />
            </div>
        </div>
    );
}

export default LeftPanel;
