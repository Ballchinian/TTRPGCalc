import { useState } from "react";
import { Button, ProgressBar } from "react-bootstrap";
import { numberInputStyle } from "./fieldStyles";

function HealthBar({ stats: { maxHealth = 0, currentHealth = 0, tempHP = 0 } = {}, onChange }) {
    const [typed, setTyped] = useState(null);
    const commit = () => { onChange(typed); setTyped(null); };

    if (typed === null) {
        return (
            <ProgressBar
                variant="success" now={maxHealth ? (currentHealth / maxHealth) * 100 : 100}
                label={`${currentHealth}/${maxHealth}${tempHP > 0 ? ` 🛡️+${tempHP}` : ""}`}
                className="mb-2" style={{ cursor: "pointer" }}
                onClick={e => { e.stopPropagation(); setTyped(String(currentHealth)); }}
            />
        );
    }
    return (
        <div className="d-flex gap-1 mb-2" onClick={e => e.stopPropagation()}>
            <input
                type="number" value={typed} min={0} max={maxHealth} autoFocus
                onChange={e => setTyped(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setTyped(null); }}
                style={{ ...numberInputStyle, width: "70px" }}
            />
            <Button size="sm" variant="success" onClick={commit}>✓</Button>
            <Button size="sm" variant="secondary" onClick={() => setTyped(null)}>✕</Button>
        </div>
    );
}

export default HealthBar;
