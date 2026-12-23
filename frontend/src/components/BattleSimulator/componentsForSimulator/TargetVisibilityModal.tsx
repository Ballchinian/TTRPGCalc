import { useState, type CSSProperties } from "react";
import { Button } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";
import type { TargetFlatCheck } from "../../../utils/traitFlatChecks";

interface RolledCheck extends TargetFlatCheck {
    roll: number;
    reached: boolean;
}

interface TargetVisibilityModalProps {
    checks: TargetFlatCheck[];
    onConfirm: (missedIds: string[]) => void;
    onCancel: () => void;
}

const rowStyle: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "6px 0" };
const rollStyle: CSSProperties = { fontSize: "20px", fontWeight: 700, minWidth: "34px", textAlign: "right" };

const rollFor = (check: TargetFlatCheck): RolledCheck => {
    const roll = Math.floor(Math.random() * 20) + 1;
    return { ...check, roll, reached: roll >= check.dc };
};

const CheckRow = ({ check, onToggle }: { check: RolledCheck; onToggle: () => void }) => (
    <div style={rowStyle}>
        <span id={`visibility-${check.id}`}>
            {check.name}
            <span className="small text-muted"> ({check.source}, DC {check.dc})</span>
        </span>
        <span style={{ ...rollStyle, color: check.reached ? "var(--app-success)" : "var(--app-danger)" }}>{check.roll}</span>
        <Button size="sm" variant={check.reached ? "success" : "outline-danger"} aria-describedby={`visibility-${check.id}`} onClick={onToggle}>
            {check.reached ? "Reached" : "Missed"}
        </Button>
    </div>
);

function TargetVisibilityModal({ checks, onConfirm, onCancel }: TargetVisibilityModalProps) {
    const [rolled, setRolled] = useState(() => checks.map(rollFor));
    const missedIds = rolled.filter(c => !c.reached).map(c => c.id);
    const toggle = (id: string) => setRolled(list => list.map(c => (c.id === id ? { ...c, reached: !c.reached } : c)));

    return (
        <DarkModal show title="Flat Check - Visibility" onHide={onCancel}>
            <p className="small text-muted mb-2">
                These targets are hard to see. A failed check means the action never reaches them, so
                they are dropped from this action rather than costing it entirely.
            </p>
            {rolled.map(c => <CheckRow key={c.id} check={c} onToggle={() => toggle(c.id)} />)}
            <div className="d-flex gap-2 justify-content-center mt-3">
                <Button variant="success" onClick={() => onConfirm(missedIds)}>
                    {missedIds.length === rolled.length ? "Lose the action" : "Continue"}
                </Button>
                <Button variant="secondary" onClick={onCancel}>Cancel</Button>
            </div>
        </DarkModal>
    );
}

export default TargetVisibilityModal;
