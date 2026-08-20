import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Card, Modal } from "react-bootstrap";
import BattleReadout from "../SavedBattles/BattleReadout";
import { restoreBattle, hasUnsavedChanges } from "../SavedBattles/battleSnapshot";
import {
    exampleSnapshot, EXAMPLE_BATTLE_NAME, EXAMPLE_BATTLE_NOTES, EXAMPLE_BATTLE_TAGS, EXAMPLE_HIGHLIGHTS,
} from "../../data/exampleBattle";

const RECAP_PATH = "/battle-calculator/battle-simulator/recap";

/*
    A finished fight anyone can read, account or not. Public, because the whole difficulty of
    explaining this app is that a blank simulator shows none of what it is for: the recap only says
    anything after someone has spent three rounds putting numbers into it.

    Signed in, the same battle loads into the live stores and opens in the real recap, with every
    filter, chart and condition trace working on it. Signed out it stops at the readout, which is as
    far as anything goes without somewhere to load a battle into.
*/
function ExampleBattle({ authed = false }) {
    const navigate = useNavigate();
    //Set when loading would discard a battle in progress, so the load waits on an answer
    const [confirming, setConfirming] = useState(false);

    const load = () => {
        restoreBattle(exampleSnapshot());
        navigate(RECAP_PATH);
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

            <Card className="mt-4">
                <Card.Body>
                    {authed ? (
                        <>
                            <h5 className="mb-2">Open it properly</h5>
                            <p className="text-muted small mb-3">
                                The table above is the summary. Loading the battle puts it in the full recap, where
                                every round can be opened, every condition followed back to whoever applied it, and
                                the damage split into charts by source. It replaces whatever battle you have in
                                progress, so save that first if you want it.
                            </p>
                            <Button variant="success" onClick={handleLoad}>Load the example battle</Button>
                        </>
                    ) : (
                        <>
                            <h5 className="mb-2">Run your own</h5>
                            <p className="text-muted small mb-3">
                                This page needs no account. Building characters, resolving a fight, and keeping
                                battles to compare later all do, because they are stored against you rather than in
                                this browser. An account is free and takes an email and a password.
                            </p>
                            <div className="d-flex flex-wrap gap-2">
                                <Link to="/register"><Button variant="success">Create a free account</Button></Link>
                                <Link to="/"><Button variant="outline-light">Sign in</Button></Link>
                            </div>
                        </>
                    )}
                </Card.Body>
            </Card>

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
