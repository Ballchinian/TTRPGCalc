import { useState } from "react";
import { Button, Modal } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";
import { usePlanRecorderStore } from "../../../store/planRecorderStore";
import { useRecapStore, describeDroppedRounds } from "../../../store/recapStore";
import { useRewindStore } from "../../../store/rewindStore";
import { hasUnsavedChanges } from "../../SavedBattles/battleSnapshot";
import SaveBattleModal from "./SaveBattleModal";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function resetEverything() {
    useRecapStore.getState().clearRecap();
    useBattleStore.getState().resetBattle();
    useRewindStore.getState().clearRewind();
    usePlanRecorderStore.getState().clearTakes();
}

function startOver() {
    useRewindStore.getState().capture("Start over from round 1");
    useRecapStore.getState().clearRecap();
    useBattleStore.getState().resetRound();
}

function BattlePanel() {
    const [showSave, setShowSave] = useState(false);
    const [confirmingReset, setConfirmingReset] = useState(false);

    const recapHistory = useRecapStore(state => state.recapHistory);
    const droppedRounds = useRecapStore(state => state.droppedRounds);
    const hasBattle = useBattleStore(state => (state.parties.heroes.length + state.parties.foes.length) > 0);
    const pendingAction = useBattleStore(state => state.pendingAction);

    const rounds = Object.values(recapHistory);
    const actionCount = rounds.reduce((sum, entries) => sum + entries.length, 0);
    const droppedNotice = describeDroppedRounds(droppedRounds);

    const handleReset = () => {
        if (hasUnsavedChanges()) setConfirmingReset(true);
        else resetEverything();
    };

    return (
        <>
            <div className="border border-secondary rounded p-2">
                <div className="fw-semibold">This battle</div>
                <div className="small mb-2">
                    {actionCount === 0
                        ? "Nothing recorded yet"
                        : `${plural(actionCount, "action")} recorded over ${plural(rounds.length, "round")}`}
                </div>
                {droppedNotice && <div className="text-warning small mb-2">{droppedNotice} no longer kept</div>}

                <Button variant="success" size="sm" className="w-100 mb-1" onClick={() => setShowSave(true)} disabled={!hasBattle}>
                    Save Battle
                </Button>
                <Button
                    variant="outline-light" size="sm" className="w-100 mb-1" onClick={startOver}
                    disabled={actionCount === 0 || !!pendingAction}
                    title="Forgets the recorded actions and goes back to round 1. Everyone stays as they are."
                >
                    Clear Recorded Actions
                </Button>
                <Button variant="danger" size="sm" className="w-100" onClick={handleReset} disabled={!hasBattle}>
                    Reset Battle
                </Button>
            </div>

            <SaveBattleModal show={showSave} onHide={() => setShowSave(false)} onSaved={() => setShowSave(false)} />

            <Modal show={confirmingReset} onHide={() => setConfirmingReset(false)} centered>
                <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                    <Modal.Title>Reset without saving?</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-dark text-white">
                    This battle has changes that are not in any saved slot. Resetting clears the board, and there is
                    no way back to it afterwards.
                </Modal.Body>
                <Modal.Footer className="bg-dark border-secondary">
                    <Button variant="secondary" onClick={() => setConfirmingReset(false)}>Keep this battle</Button>
                    <Button variant="danger" onClick={() => { resetEverything(); setConfirmingReset(false); }}>Reset anyway</Button>
                </Modal.Footer>
            </Modal>
        </>
    );
}

export default BattlePanel;
