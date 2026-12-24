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
    const footer = <DialogButtons cancel="Keep this fight" onCancel={close} variant="danger" confirm="Remove everyone" onConfirm={reset} />;

    return (
        <>
            <Button variant="outline-danger" size="sm" onClick={() => setConfirming(true)} disabled={!hasBattle}>
                Clear the fight
            </Button>
            <DarkModal show={confirming} onHide={close} title="Clear this fight?" footer={footer}>
                This removes everyone from the fight, and it cannot be undone. Your saved characters are not deleted.
            </DarkModal>
        </>
    );
}

export default ResetBattleButton;
