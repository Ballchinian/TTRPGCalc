import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, Modal } from "react-bootstrap";
import BattleReadout from "../SavedBattles/BattleReadout";
import AccountNotice from "../utility/AccountNotice";
import { restoreBattle, hasUnsavedChanges } from "../SavedBattles/battleSnapshot";
import {
    exampleSnapshot, EXAMPLE_BATTLE_NAME, EXAMPLE_BATTLE_NOTES, EXAMPLE_BATTLE_TAGS, EXAMPLE_HIGHLIGHTS,
} from "../../data/exampleBattle";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";

/*
    A finished fight anyone can read, account or not. Public, because the whole difficulty of
    explaining this app is that a blank simulator shows none of what it is for.

    Signed in, the same battle loads into the simulator. Signed out it stops at the readout, which is
    as far as anything goes without somewhere to load a battle into.
*/
function ExampleBattle({ authed = false }) {
    const navigate = useNavigate();
    //Set when loading would discard a battle in progress, so the load waits on an answer
    const [confirming, setConfirming] = useState(false);

    const load = () => {
        restoreBattle(exampleSnapshot());
        navigate(SIMULATOR_PATH);
    };

    const handleLoad = () => {
        if (hasUnsavedChanges()) setConfirming(true);
        else load();
    };

    return (
        <div className="container py-4 text-white" style={{ maxWidth: "900px" }}>
            <div className="mb-3">
                <h2 className="mb-1">{EXAMPLE_BATTLE_NAME}</h2>
                <div className="text-muted small">An example battle, resolved and recorded</div>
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

            <BattleReadout data={exampleSnapshot()} />

            <div className="mt-4">
                {authed ? (
                    <Card>
                        <Card.Body>
                            <h5 className="mb-2">Open it properly</h5>
                            <p className="text-muted small mb-3">
                                Loading the battle puts everyone on the simulator's board as the fight left them, so
                                you can carry it on or save it to compare with one of your own. It replaces whatever
                                battle you have in progress, so save that first if you want it.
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
                    You have a battle with actions that are not in any saved slot. Loading the example replaces it,
                    and there is no way back to it afterwards.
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
