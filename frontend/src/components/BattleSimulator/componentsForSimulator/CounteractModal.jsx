import { useState } from "react";
import { Button, Col, Form, Row } from "react-bootstrap";
import { OUTCOME_LABELS } from "../../../data/outcomeDefs";
import { rankLabel } from "../../../data/spellRanks";
import {
    counteractModifier, counteracts, degreeOfSuccess, effectDefence, mostLikelyOutcome, outcomeChances, reachOfOutcome,
} from "../../../utils/counteract";
import DarkModal from "../../utility/DarkModal";
import PlainButton from "../../utility/PlainButton";

const boxStyle = { textAlign: "center", padding: "10px", borderRadius: "6px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", marginBottom: "12px" };
const rollStyle = { fontSize: "30px", fontWeight: 700, lineHeight: 1.1 };
const outcomeBtnStyle = (active) => ({
    padding: "3px 10px", fontSize: "12px", borderRadius: "4px",
    background: active ? "#2f5fc4" : "rgba(255,255,255,0.08)",
    color: "white", border: active ? "none" : "1px solid rgba(255,255,255,0.2)",
});

const OUTCOMES = ["criticalSuccess", "success", "failure", "criticalFailure"];
const percent = (chance) => `${Math.round(chance * 100)}%`;

const NumberField = ({ label, min, max, value, onChange }) => (
    <Form.Group as={Col} xs={4} controlId={`counteract-${label.replace(" ", "-")}`}>
        <Form.Label className="small">{label}</Form.Label>
        <Form.Control
            type="number" size="sm" min={min} max={max} value={value}
            onChange={e => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))}
        />
    </Form.Group>
);

function CheckResult({ roll, modifier, dc, outcome, chance }) {
    const rolled = roll !== null;
    return (
        <div style={boxStyle}>
            <div style={rollStyle}>
                {rolled ? roll : `+${modifier}`} <span className="small text-muted">{rolled && `+${modifier} `}vs DC {dc}</span>
            </div>
            <div className="small text-muted">
                {OUTCOME_LABELS[outcome]}{!rolled && ` is most likely at ${percent(chance)}`}
            </div>
        </div>
    );
}

const OutcomePicker = ({ chances, outcome, onPick }) => (
    <div className="d-flex gap-1 justify-content-center flex-wrap mb-3">
        {OUTCOMES.map(key => (
            <PlainButton key={key} aria-pressed={outcome === key} style={outcomeBtnStyle(outcome === key)} onClick={() => onPick(key)}>
                {OUTCOME_LABELS[key]} {percent(chances[key])}
            </PlainButton>
        ))}
    </div>
);

function verdict(outcome, reach, targetRank, works) {
    if (reach === null) return "A critical failure counteracts nothing.";
    return `${works ? "Counteracted" : "Not counteracted"}: ${OUTCOME_LABELS[outcome]} reaches ${rankLabel(reach)} rank and the effect is ${rankLabel(targetRank)}.`;
}

function CounteractModal({ actor, target, effect, diceMode, onConfirm, onCancel }) {
    const defence = effectDefence(effect);
    const modifier = counteractModifier(actor);
    const [dc, setDc] = useState(defence.dc);
    const [targetRank, setTargetRank] = useState(defence.rank);
    const [counteractRank, setCounteractRank] = useState(Math.max(1, defence.rank));
    const [roll] = useState(() => (diceMode === "luck" ? Math.floor(Math.random() * 20) + 1 : null));

    const chances = outcomeChances(dc, modifier);
    const suggested = roll === null ? mostLikelyOutcome(dc, modifier) : degreeOfSuccess(dc, modifier, roll);
    const [outcome, setOutcome] = useState(suggested);
    const works = counteracts(outcome, counteractRank, targetRank);

    return (
        <DarkModal show title={<>Counteract {effect.slug}</>} onHide={onCancel}>
            <p className="small text-muted mb-2">
                {actor?.name ?? "The actor"} attempts to counteract {effect.slug} on {target?.name ?? "the target"}.
                {defence.recorded
                    ? " Rank and DC come from the spell that applied it."
                    : " Nothing recorded where this came from, so set its rank and DC before rolling."}
            </p>
            <Row className="mb-3">
                <NumberField label="Effect DC" min={2} max={60} value={dc} onChange={setDc} />
                <NumberField label="Effect rank" min={1} max={10} value={targetRank} onChange={setTargetRank} />
                <NumberField label="Your rank" min={1} max={10} value={counteractRank} onChange={setCounteractRank} />
            </Row>
            <CheckResult roll={roll} modifier={modifier} dc={dc} outcome={suggested} chance={chances[suggested]} />
            <OutcomePicker chances={chances} outcome={outcome} onPick={setOutcome} />
            <p className="small mb-3" style={{ color: works ? "var(--app-success)" : "var(--app-danger)" }}>
                {verdict(outcome, reachOfOutcome(outcome, counteractRank), targetRank, works)}
            </p>
            <div className="d-flex gap-2 justify-content-center">
                <Button variant={works ? "success" : "secondary"} onClick={() => onConfirm({ outcome, works, dc, targetRank, counteractRank })}>
                    {works ? "Remove the effect" : "Leave it in place"}
                </Button>
                <Button variant="outline-secondary" onClick={onCancel}>Cancel</Button>
            </div>
        </DarkModal>
    );
}

export default CounteractModal;
