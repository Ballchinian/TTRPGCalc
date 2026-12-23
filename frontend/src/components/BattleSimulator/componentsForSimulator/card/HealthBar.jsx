import { useState } from "react";
import { Button } from "react-bootstrap";
import PlainButton from "../../../utility/PlainButton";
import { numberInputStyle } from "./fieldStyles";

const barStyle = (filled) => ({
    background: `linear-gradient(to right, #1e7e34 ${filled}%, #343a40 ${filled}%)`,
    borderRadius: "6px", color: "white", fontSize: "12px",
});

function HealthBar({ stats: { maxHealth = 0, currentHealth = 0, tempHP = 0 } = {}, onChange }) {
    const [typed, setTyped] = useState(null);
    const commit = () => { onChange(typed); setTyped(null); };

    if (typed === null) {
        const label = `${currentHealth}/${maxHealth}${tempHP > 0 ? ` 🛡️+${tempHP}` : ""}`;
        return (
            <PlainButton
                className="w-100 mb-2" aria-label={`Health ${label}, change it`}
                style={barStyle(maxHealth ? (currentHealth / maxHealth) * 100 : 100)}
                onClick={() => setTyped(String(currentHealth))}
            >
                {label}
            </PlainButton>
        );
    }
    return (
        <div className="d-flex gap-1 mb-2" data-card-form>
            <input
                type="number" value={typed} min={0} max={maxHealth} autoFocus aria-label="Current health"
                onChange={e => setTyped(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setTyped(null); }}
                style={{ ...numberInputStyle, width: "70px" }}
            />
            <Button size="sm" variant="success" aria-label="Save health" onClick={commit}>✓</Button>
            <Button size="sm" variant="secondary" aria-label="Cancel" onClick={() => setTyped(null)}>✕</Button>
        </div>
    );
}

export default HealthBar;
