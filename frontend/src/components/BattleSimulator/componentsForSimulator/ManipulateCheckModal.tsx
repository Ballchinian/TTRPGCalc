import { useState } from "react";
import { Button } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";
import type { FlatCheck } from "../../../utils/traitFlatChecks";

interface ManipulateCheckModalProps {
    checks: FlatCheck[];
    onPass: () => void;
    onFail: () => void;
}

const TRAIT_LABELS: Partial<Record<string, string>> = { manipulate: "Manipulate", spell: "Cast a Spell", attack: "Attack" };

function ManipulateCheckModal({ checks, onPass, onFail }: ManipulateCheckModalProps) {
    const [roll] = useState(() => Math.floor(Math.random() * 20) + 1);
    const hardest = checks.reduce((worst, c) => (c.dc > worst.dc ? c : worst));
    const passed = roll >= hardest.dc;
    return (
        <DarkModal show title={<>Flat Check - {hardest.trait && (TRAIT_LABELS[hardest.trait] ?? hardest.trait)}</>} onHide={onFail}>
            <p className="small text-muted mb-2">
                {checks.map(c => c.source).join(", ")} forces a DC {hardest.dc} flat check on this action - on a failure it's lost.
            </p>
            <div className="text-center mb-3" style={{ fontSize: "28px", fontWeight: 700, color: passed ? "var(--app-success)" : "var(--app-danger)" }}>
                {roll}{" "}
                <span style={{ fontSize: "14px", color: "var(--app-muted)" }}>vs DC {hardest.dc} - {passed ? "Pass" : "Fail"}</span>
            </div>
            <div className="d-flex gap-2 justify-content-center">
                <Button variant="success" onClick={onPass}>Keep action (passed)</Button>
                <Button variant="danger" onClick={onFail}>Lose action (failed)</Button>
            </div>
        </DarkModal>
    );
}

export default ManipulateCheckModal;
