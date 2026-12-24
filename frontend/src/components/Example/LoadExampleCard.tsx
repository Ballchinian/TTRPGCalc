import { useState } from "react";
import { Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { combatantsOf } from "../../store/battle/combatants";
import { useBattleStore } from "../../store/battleStore";
import DarkModal from "../utility/DarkModal";
import DialogButtons from "../utility/DialogButtons";
import TitledCard from "../utility/TitledCard";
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
        <TitledCard title="Open it properly" titleClass="mb-2">
            <p className="text-muted small mb-3">
                Loading the battle puts the same fighters on the simulator's board at full health, with
                weapons and spells ready, so you can play it yourself. It replaces whatever battle you have in progress.
            </p>
            <Button variant="success" onClick={loadOrAsk}>Load the example battle</Button>
            <DarkModal show={confirming} onHide={() => setConfirming(false)} title="Replace the battle in progress?" footer={footer}>
                You already have a battle on the board. Loading the example replaces it, and there is no way
                back to it afterwards.
            </DarkModal>
        </TitledCard>
    );
}

export default LoadExampleCard;
