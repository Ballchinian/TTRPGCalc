import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, Modal } from "react-bootstrap";
import { useBattleStore } from "../../store/battleStore";
import { combatantsOf } from "../../store/battle/combatants";
import AccountNotice from "../utility/AccountNotice";
import FightReadout from "./FightReadout";
import { loadExampleBattle } from "./loadExampleBattle";
import {
    exampleBoard, EXAMPLE_ROUNDS, EXAMPLE_BATTLE_NAME, EXAMPLE_BATTLE_NOTES, EXAMPLE_BATTLE_TAGS, EXAMPLE_HIGHLIGHTS,
} from "./fightData";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";

function ExampleBattle({ authed = false }) {
    const navigate = useNavigate();
    const [confirming, setConfirming] = useState(false);

    const load = () => {
        loadExampleBattle();
        navigate(SIMULATOR_PATH);
    };

    const handleLoad = () => {
        if (combatantsOf(useBattleStore.getState().parties).length > 0) setConfirming(true);
        else load();
    };

    return (
        <div className="container py-4 text-white" style={{ maxWidth: "900px" }}>
            <div className="mb-3">
                <h2 className="mb-1">{EXAMPLE_BATTLE_NAME}</h2>
                <div className="text-muted small">An example battle, already played out</div>
            </div>

            <p className="lead">{EXAMPLE_BATTLE_NOTES}</p>
            <div className="mb-4 d-flex flex-wrap gap-1">
                {EXAMPLE_BATTLE_TAGS.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
            </div>

            <Card className="mb-4">
                <Card.Body>
                    <h5 className="mb-3">What this fight is here to show</h5>
                    {EXAMPLE_HIGHLIGHTS.map(({ heading, body }) => (
                        <div key={heading} className="mb-3">
                            <div className="fw-semibold">{heading}</div>
                            <div className="text-muted small">{body}</div>
                        </div>
                    ))}
                </Card.Body>
            </Card>

            <FightReadout parties={exampleBoard().parties} rounds={EXAMPLE_ROUNDS} />

            <div className="mt-4">
                {authed ? (
                    <Card>
                        <Card.Body>
                            <h5 className="mb-2">Open it properly</h5>
                            <p className="text-muted small mb-3">
                                Loading the battle puts everyone on the simulator's board as the fight left them, so
                                you can carry it on. It replaces whatever battle you have in progress.
                            </p>
                            <Button variant="success" onClick={handleLoad}>Load the example battle</Button>
                        </Card.Body>
                    </Card>
                ) : (
                    <AccountNotice heading="Reading this needed no account. Running your own does." />
                )}
            </div>

            <Modal show={confirming} onHide={() => setConfirming(false)} centered>
                <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                    <Modal.Title>Replace the battle in progress?</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-dark text-white">
                    You already have a battle on the board. Loading the example replaces it, and there is no way
                    back to it afterwards.
                </Modal.Body>
                <Modal.Footer className="bg-dark border-secondary">
                    <Button variant="secondary" onClick={() => setConfirming(false)}>Keep what I have</Button>
                    <Button variant="danger" onClick={load}>Load the example anyway</Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default ExampleBattle;
