import { useState } from "react";
import { Button, Card } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { combatantsOf } from "../../store/battle/combatants";
import { useBattleStore } from "../../store/battleStore";
import DarkModal from "../utility/DarkModal";
import DialogButtons from "../utility/DialogButtons";
import { loadExampleBattle } from "./loadExampleBattle";

function LoadExampleCard() {
    const navigate = useNavigate();
    const [confirming, setConfirming] = useState(false);
    const load = () => {
        loadExampleBattle();
        navigate("/battle-calculator/battle-simulator");
    };
    const loadOrAsk = () => {
        if (combatantsOf(useBattleStore.getState().parties).length > 0) setConfirming(true);
        else load();
    };
    const footer = (
        <DialogButtons
            cancel="Keep what I have" onCancel={() => setConfirming(false)}
            variant="danger" confirm="Load the example anyway" onConfirm={load}
        />
    );

    return (
        <Card>
            <Card.Body>
                <h5 className="mb-2">Open it properly</h5>
                <p className="text-muted small mb-3">
                    Loading the battle puts everyone on the simulator's board as the fight left them, so
                    you can carry it on. It replaces whatever battle you have in progress.
                </p>
                <Button variant="success" onClick={loadOrAsk}>Load the example battle</Button>
            </Card.Body>
            <DarkModal show={confirming} onHide={() => setConfirming(false)} title="Replace the battle in progress?" footer={footer}>
                You already have a battle on the board. Loading the example replaces it, and there is no way
                back to it afterwards.
            </DarkModal>
        </Card>
    );
}

export default LoadExampleCard;
