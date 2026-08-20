import { useMemo, useState } from "react";
import { Modal, Button } from "react-bootstrap";

/*
    Flat check the targets force on the attacker before anything is rolled: a concealed creature is
    DC 5, a hidden or undetected one DC 11. A miss costs that target rather than the whole action, so
    each is rolled on its own and can be overridden, the same way the choose-mode outcome pick works.
*/
const rowStyle = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "6px 0" };
const rollStyle = { fontSize: "20px", fontWeight: 700, minWidth: "34px", textAlign: "right" };

function TargetVisibilityModal({ checks, onConfirm, onCancel }) {
    //Rolled once on open so a rerender does not reroll the same check
    const rolls = useMemo(
        () => Object.fromEntries(checks.map(c => [c.id, Math.floor(Math.random() * 20) + 1])),
        [checks],
    );
    const [hit, setHit] = useState(() => Object.fromEntries(checks.map(c => [c.id, rolls[c.id] >= c.dc])));

    const missedIds = checks.filter(c => !hit[c.id]).map(c => c.id);
    const allMissed = missedIds.length === checks.length;

    return (
        <Modal show centered onHide={onCancel}>
            <Modal.Header closeButton className="bg-dark text-white border-secondary">
                <Modal.Title>Flat Check - Visibility</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                <p className="small text-muted mb-2">
                    These targets are hard to see. A failed check means the action never reaches them, so
                    they are dropped from this action rather than costing it entirely.
                </p>
                {checks.map(c => (
                    <div key={c.id} style={rowStyle}>
                        <span>
                            {c.name}
                            <span className="small text-muted"> ({c.source}, DC {c.dc})</span>
                        </span>
                        <span style={{ ...rollStyle, color: hit[c.id] ? "var(--app-success)" : "var(--app-danger)" }}>
                            {rolls[c.id]}
                        </span>
                        <Button
                            size="sm"
                            variant={hit[c.id] ? "success" : "outline-danger"}
                            onClick={() => setHit(h => ({ ...h, [c.id]: !h[c.id] }))}
                        >
                            {hit[c.id] ? "Reached" : "Missed"}
                        </Button>
                    </div>
                ))}
                <div className="d-flex gap-2 justify-content-center mt-3">
                    <Button variant="success" onClick={() => onConfirm(missedIds)}>
                        {allMissed ? "Lose the action" : "Continue"}
                    </Button>
                    <Button variant="secondary" onClick={onCancel}>Cancel</Button>
                </div>
            </Modal.Body>
        </Modal>
    );
}

export default TargetVisibilityModal;
