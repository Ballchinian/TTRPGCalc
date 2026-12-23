import { useState } from "react";
import PlainButton from "../../../utility/PlainButton";
import LogText from "./LogText";

const listStyle = { marginTop: "5px", paddingLeft: "8px", borderLeft: "1px solid rgba(255,255,255,0.1)" };
const effectStyle = { fontSize: "12px", color: "rgba(255,255,255,0.6)", paddingLeft: "6px" };
const facesStyle = { color: "rgba(255,255,255,0.6)", marginLeft: "6px" };
const headingStyle = { marginTop: "6px", fontSize: "13px", color: "rgba(255,255,255,0.85)" };

function Outcome({ outcome: { label, chance, faces, summary, summaryParts }, onChoose }) {
    const heading = (
        <>
            {label} ({chance}%)
            {faces && <span style={facesStyle}>on {faces.min === faces.max ? faces.min : `${faces.min}-${faces.max}`}</span>}
        </>
    );
    return (
        <div className={onChoose ? "log-outcome log-outcome-choice" : "log-outcome"}>
            {onChoose ? <PlainButton className="stretched-link" onClick={onChoose}>{heading}</PlainButton> : <div>{heading}</div>}
            <div style={effectStyle}>{summaryParts ? <LogText parts={summaryParts} /> : summary}</div>
        </div>
    );
}

function OutcomeList({ outcomes, onChoose }) {
    const [expanded, setExpanded] = useState(false);
    const isOpen = !!onChoose || expanded;
    return (
        <>
            {onChoose ? <div style={headingStyle}>▾ Outcomes</div> : (
                <PlainButton style={headingStyle} aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>
                    {expanded ? "▾" : "▸"} Outcomes
                </PlainButton>
            )}
            {isOpen && (
                <div style={listStyle}>
                    {outcomes.map(o => (
                        <Outcome key={o.label} outcome={o} onChoose={onChoose && (() => onChoose(o.applyKey))} />
                    ))}
                </div>
            )}
        </>
    );
}

export default OutcomeList;
