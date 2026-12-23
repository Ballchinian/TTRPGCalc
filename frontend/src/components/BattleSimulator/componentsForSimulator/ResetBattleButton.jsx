import { useState } from "react";
import { Button, Modal } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";
import { combatantsOf } from "../../../store/battle/combatants";
import { useRewindStore } from "../../../store/rewindStore";

function ResetBattleButton() {
    const [confirming, setConfirming] = useState(false);
    const hasBattle = useBattleStore(state => combatantsOf(state.parties).length > 0);

    const reset = () => {
        useBattleStore.getState().resetBattle();
        useRewindStore.getState().clearRewind();
        setConfirming(false);
    };

    return (
        <>
            <Button variant="danger" className="mb-2" onClick={() => setConfirming(true)} disabled={!hasBattle}>
                Reset Battle
            </Button>

            <Modal show={confirming} onHide={() => setConfirming(false)} centered>
                <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                    <Modal.Title>Reset this battle?</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-dark text-white">
                    This takes everyone off the board, and there is no way back to the battle afterwards. Your
                    characters are not deleted.
                </Modal.Body>
                <Modal.Footer className="bg-dark border-secondary">
                    <Button variant="secondary" onClick={() => setConfirming(false)}>Keep this battle</Button>
                    <Button variant="danger" onClick={reset}>Reset battle</Button>
                </Modal.Footer>
            </Modal>
        </>
    );
}

export default ResetBattleButton;
