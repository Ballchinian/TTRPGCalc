import { useMemo, useState } from "react";
import { Modal, Button, Form, Row, Col } from "react-bootstrap";
import { OUTCOME_LABELS } from "../../../data/outcomeDefs";
import { rankLabel } from "../../../data/spellRanks";
import {
    degreeOfSuccess, counteracts, reachOfOutcome, effectDefence,
    counteractModifier, outcomeChances, mostLikelyOutcome,
} from "../../../utils/counteract";

/*
    Attempting to counteract one condition. The effect's rank and DC come from the spell that applied
    it, and are editable because a condition put on by hand recorded neither: a guessed DC the player
    can correct beats a hidden one they cannot.
*/
const boxStyle = { textAlign: "center", padding: "10px", borderRadius: "6px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", marginBottom: "12px" };
const rollStyle = { fontSize: "30px", fontWeight: 700, lineHeight: 1.1 };
const outcomeBtnStyle = (active) => ({
    padding: "3px 10px", fontSize: "12px", borderRadius: "4px", cursor: "pointer",
    background: active ? "rgba(90,140,255,0.85)" : "rgba(255,255,255,0.08)",
    color: "white", border: active ? "none" : "1px solid rgba(255,255,255,0.2)",
});

const OUTCOMES = ["criticalSuccess", "success", "failure", "criticalFailure"];

function CounteractModal({ actor, target, effect, diceMode, onConfirm, onCancel }) {
    const defence = effectDefence(effect);
    const [dc, setDc] = useState(defence.dc);
    const [targetRank, setTargetRank] = useState(defence.rank);
    //A caster counteracts at the rank of the slot they spend; their highest is the sensible default
    const [counteractRank, setCounteractRank] = useState(Math.max(1, defence.rank));
    const modifier = counteractModifier(actor);

    //Rolled once on open so a rerender does not reroll the same check
    const roll = useMemo(() => Math.floor(Math.random() * 20) + 1, []);
    const chances = outcomeChances(dc, modifier);
    const suggested = diceMode === "luck" ? degreeOfSuccess(dc, modifier, roll) : mostLikelyOutcome(dc, modifier);
    const [outcome, setOutcome] = useState(suggested);

    const works = counteracts(outcome, counteractRank, targetRank);
    const reach = reachOfOutcome(outcome, counteractRank);

    return (
        <Modal show centered onHide={onCancel}>
            <Modal.Header closeButton className="bg-dark text-white border-secondary">
                <Modal.Title>Counteract {effect.slug}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                <p className="small text-muted mb-2">
                    {actor?.name ?? "The actor"} attempts to counteract {effect.slug} on {target?.name ?? "the target"}.
                    {defence.recorded
                        ? " Rank and DC come from the spell that applied it."
                        : " Nothing recorded where this came from, so set its rank and DC before rolling."}
                </p>

                <Row className="mb-3">
                    <Col xs={4}>
                        <Form.Label className="small">Effect DC</Form.Label>
                        <Form.Control type="number" size="sm" min={2} max={60} value={dc}
                            onChange={e => setDc(Math.max(2, Math.min(60, Number(e.target.value) || 0)))} />
                    </Col>
                    <Col xs={4}>
                        <Form.Label className="small">Effect rank</Form.Label>
                        <Form.Control type="number" size="sm" min={1} max={10} value={targetRank}
                            onChange={e => setTargetRank(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} />
                    </Col>
                    <Col xs={4}>
                        <Form.Label className="small">Your rank</Form.Label>
                        <Form.Control type="number" size="sm" min={1} max={10} value={counteractRank}
                            onChange={e => setCounteractRank(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} />
                    </Col>
                </Row>

                <div style={boxStyle}>
                    {diceMode === "luck" ? (
                        <>
                            <div style={rollStyle}>{roll} <span className="small text-muted">+{modifier} vs DC {dc}</span></div>
                            <div className="small text-muted">{OUTCOME_LABELS[suggested]}</div>
                        </>
                    ) : (
                        <>
                            <div style={rollStyle}>+{modifier} <span className="small text-muted">vs DC {dc}</span></div>
                            <div className="small text-muted">
                                {OUTCOME_LABELS[suggested]} is most likely at {Math.round(chances[suggested] * 100)}%
                            </div>
                        </>
                    )}
                </div>

                <div className="d-flex gap-1 justify-content-center flex-wrap mb-3">
                    {OUTCOMES.map(key => (
                        <span key={key} role="button" style={outcomeBtnStyle(outcome === key)} onClick={() => setOutcome(key)}>
                            {OUTCOME_LABELS[key]} {Math.round(chances[key] * 100)}%
                        </span>
                    ))}
                </div>

                <p className="small mb-3" style={{ color: works ? "var(--app-success)" : "var(--app-danger)" }}>
                    {works
                        ? `Counteracted: ${OUTCOME_LABELS[outcome]} reaches ${rankLabel(reach)} rank and the effect is ${rankLabel(targetRank)}.`
                        : reach === null
                            ? "A critical failure counteracts nothing."
                            : `Not counteracted: ${OUTCOME_LABELS[outcome]} reaches ${rankLabel(reach)} rank and the effect is ${rankLabel(targetRank)}.`}
                </p>

                <div className="d-flex gap-2 justify-content-center">
                    <Button variant={works ? "success" : "secondary"} onClick={() => onConfirm({ outcome, works, dc, targetRank, counteractRank })}>
                        {works ? "Remove the effect" : "Leave it in place"}
                    </Button>
                    <Button variant="outline-secondary" onClick={onCancel}>Cancel</Button>
                </div>
            </Modal.Body>
        </Modal>
    );
}

export default CounteractModal;
