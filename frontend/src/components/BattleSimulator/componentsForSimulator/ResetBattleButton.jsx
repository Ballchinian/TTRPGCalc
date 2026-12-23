import { useState } from "react";
import { Button } from "react-bootstrap";
import { combatantsOf } from "../../../store/battle/combatants";
import { useBattleStore } from "../../../store/battleStore";
import { useRewindStore } from "../../../store/rewindStore";
import DarkModal from "../../utility/DarkModal";
import DialogButtons from "../../utility/DialogButtons";

function ResetBattleButton() {
    const [confirming, setConfirming] = useState(false);
    const hasBattle = useBattleStore(state => combatantsOf(state.parties).length > 0);
    const close = () => setConfirming(false);

    const reset = () => {
        useBattleStore.getState().resetBattle();
        useRewindStore.getState().clearRewind();
        close();
    };
    const footer = <DialogButtons cancel="Keep this battle" onCancel={close} variant="danger" confirm="Reset battle" onConfirm={reset} />;

    return (
        <>
            <Button variant="danger" className="mb-2" onClick={() => setConfirming(true)} disabled={!hasBattle}>
                Reset Battle
            </Button>
            <DarkModal show={confirming} onHide={close} title="Reset this battle?" footer={footer}>
                This takes everyone off the board, and there is no way back to the battle afterwards. Your
                characters are not deleted.
            </DarkModal>
        </>
    );
}

export default ResetBattleButton;
