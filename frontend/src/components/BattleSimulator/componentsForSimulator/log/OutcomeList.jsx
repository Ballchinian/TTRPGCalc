import { useState } from "react";
import LogText from "./LogText";

const listStyle = { marginTop: "5px", paddingLeft: "8px", borderLeft: "1px solid rgba(255,255,255,0.1)" };
const effectStyle = { fontSize: "12px", color: "rgba(255,255,255,0.4)", paddingLeft: "6px" };
const facesStyle = { color: "rgba(255,255,255,0.45)", marginLeft: "6px" };
const toggleStyle = (choosable) => ({
    marginTop: "6px",
    fontSize: "13px",
    color: choosable ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.5)",
    cursor: choosable ? "default" : "pointer",
    userSelect: "none",
});
const outcomeStyle = (choosable, isLast) => ({
    cursor: choosable ? "pointer" : "default",
    padding: "4px 6px",
    borderRadius: "4px",
    marginBottom: isLast ? 0 : "4px",
});
const highlight = (e) => { e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.08)"; };
const unhighlight = (e) => { e.currentTarget.style.backgroundColor = "transparent"; };

function Outcome({ outcome, isLast, onChoose }) {
    const { label, chance, faces, summary, summaryParts } = outcome;
    return (
        <div
            style={outcomeStyle(!!onChoose, isLast)}
            onClick={onChoose}
            onMouseEnter={onChoose && highlight}
            onMouseLeave={onChoose && unhighlight}
        >
            <div style={{ fontSize: "13px", color: onChoose ? "white" : "rgba(255,255,255,0.6)" }}>
                {label} ({chance}%)
                {faces && <span style={facesStyle}>on {faces.min === faces.max ? faces.min : `${faces.min}-${faces.max}`}</span>}
            </div>
            <div style={effectStyle}>{summaryParts ? <LogText parts={summaryParts} /> : summary}</div>
        </div>
    );
}

//onChoose is only given while the outcome is still to be picked, which keeps the list open
function OutcomeList({ outcomes, onChoose }) {
    const [expanded, setExpanded] = useState(false);
    const isOpen = !!onChoose || expanded;
    return (
        <>
            <div style={toggleStyle(!!onChoose)} onClick={() => { if (!onChoose) setExpanded(open => !open); }}>
                {isOpen ? "▾" : "▸"} Outcomes
            </div>
            {isOpen && (
                <div style={listStyle}>
                    {outcomes.map((o, i) => (
                        <Outcome
                            key={o.label} outcome={o} isLast={i === outcomes.length - 1}
                            onChoose={onChoose && (() => onChoose(o.applyKey))}
                        />
                    ))}
                </div>
            )}
        </>
    );
}

export default OutcomeList;
