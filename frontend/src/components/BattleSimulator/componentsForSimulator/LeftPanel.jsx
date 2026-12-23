import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, OverlayTrigger, Tooltip, Row, Col } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";
import { useRewindStore } from "../../../store/rewindStore";
import { useHotkey } from "../../../hooks/useHotkey";
import ActionPanel from "./ActionPanel";
import CombatLog from "./CombatLog";
import SettingsModal from "./SettingsModal";
import ResetBattleButton from "./ResetBattleButton";
import RewindPanel from "./RewindPanel";
import InitiativeTracker from "./InitiativeTracker";

const WORTH_PATH = "/battle-calculator/battle-simulator/worth-it";

/*
    Every panel here is a cell of .sim-sidebar-grid, so spacing between them is the grid gap: a panel
    that sets its own bottom margin doubles it on a wide window and misaligns the columns on a narrow one.
*/
function LeftPanel() {
    const navigate = useNavigate();
    const [showSettings, setShowSettings] = useState(false);

    const round = useBattleStore(state => state.round);
    const endRound = useBattleStore(state => state.endRound);
    const pendingAction = useBattleStore(state => state.pendingAction);
    const target = useBattleStore(state => state.target);
    const action = useBattleStore(state => state.action);
    const toggleTargetActiveActor = useBattleStore(state => state.toggleTargetActiveActor);
    const toggleTargetCharacters = useBattleStore(state => state.toggleTargetCharacters);
    const resetTargetMode = useBattleStore(state => state.resetTargetMode);

    const { mode: targetMode } = target;
    const { targetType } = action;
    const showTargetButton = targetType === "single" || targetType === "aoe";

    //Ending a round ticks every duration on the board, which is the change most worth being able to undo
    const handleEndRound = () => {
        useRewindStore.getState().capture(`End of round ${round ?? 1}`);
        endRound();
    };

    useHotkey("e", handleEndRound, !pendingAction);
    useHotkey("c", toggleTargetActiveActor);
    useHotkey("t", toggleTargetCharacters, showTargetButton);
    useHotkey("Escape", resetTargetMode, !!targetMode);

    return (
        <div className="sim-sidebar">
            <SettingsModal show={showSettings} onHide={() => setShowSettings(false)} />

            <div className="sim-sidebar-grid">

                <div className="d-flex flex-column">
                    <Button variant="outline-light" className="mb-2" onClick={handleEndRound} disabled={!!pendingAction} title="Shortcut: E">
                        Round {round ?? 1}: End Round
                    </Button>

                    <Button variant="secondary" className="mb-2" onClick={() => navigate(WORTH_PATH)}>
                        ↪ Is it worth it?
                    </Button>

                    <RewindPanel />

                    <Button variant="outline-light" className="mb-2" onClick={() => setShowSettings(true)}>
                        ⚙ Settings
                    </Button>

                    <ResetBattleButton />

                    <Row className="g-2">
                        <Col xs={showTargetButton ? 6 : 12} className="d-flex">
                            <OverlayTrigger overlay={<Tooltip>Click a card to choose the active character. Shortcut: C</Tooltip>}>
                                <Button
                                    variant={targetMode === "activeActor" ? "danger" : "outline-info"}
                                    onClick={toggleTargetActiveActor}
                                    className="w-100"
                                >
                                    {targetMode === "activeActor" ? "Stop Selecting" : "Select Active Character"}
                                </Button>
                            </OverlayTrigger>
                        </Col>

                        {showTargetButton && (
                            <Col xs={6} className="d-flex">
                                <OverlayTrigger overlay={<Tooltip>Click cards to choose targets. With an action selected you can click them without this mode. Shortcut: T</Tooltip>}>
                                    <Button
                                        variant={targetMode === "targetCharacters" ? "danger" : "outline-warning"}
                                        onClick={toggleTargetCharacters}
                                        className="w-100"
                                    >
                                        {targetMode === "targetCharacters" ? "Stop Selecting" : "Select Targets"}
                                    </Button>
                                </OverlayTrigger>
                            </Col>
                        )}
                    </Row>
                </div>

                <InitiativeTracker />
                <ActionPanel />
                <CombatLog />
            </div>
        </div>
    );
}

export default LeftPanel;
