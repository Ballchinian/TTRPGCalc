import { useState } from "react";
import { Button, ProgressBar } from "react-bootstrap";
import { numberInputStyle } from "./fieldStyles";

function HealthBar({ character, onChange }) {
    const [input, setInput] = useState(null);
    const maxHealth = character.stats?.maxHealth ?? 0;
    const currentHealth = character.stats?.currentHealth ?? 0;
    const tempHP = character.stats?.tempHP ?? 0;
    const commit = () => { onChange(input); setInput(null); };

    if (input === null) {
        return (
            <ProgressBar
                variant="success" now={maxHealth ? (currentHealth / maxHealth) * 100 : 100}
                label={`${currentHealth}/${maxHealth}${tempHP > 0 ? ` 🛡️+${tempHP}` : ""}`}
                className="mb-2" style={{ cursor: "pointer" }}
                onClick={e => { e.stopPropagation(); if (character.name) setInput(String(currentHealth)); }}
            />
        );
    }
    return (
        <div className="d-flex gap-1 mb-2" onClick={e => e.stopPropagation()}>
            <input
                type="number" value={input} min={0} max={maxHealth} autoFocus
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setInput(null); }}
                style={{ ...numberInputStyle, width: "70px" }}
            />
            <Button size="sm" variant="success" onClick={commit}>✓</Button>
            <Button size="sm" variant="secondary" onClick={() => setInput(null)}>✕</Button>
        </div>
    );
}

export default HealthBar;
