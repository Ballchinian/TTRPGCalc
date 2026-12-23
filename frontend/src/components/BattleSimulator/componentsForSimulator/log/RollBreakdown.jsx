import { OverlayTrigger, Tooltip } from "react-bootstrap";

const valueStyle = { cursor: "help", borderBottom: "1px dotted rgba(255,255,255,0.6)" };
const signed = (n) => (n >= 0 ? `+${n}` : n);

function splitLabel(label) {
    const colon = label.lastIndexOf(": ");
    return colon < 0 ? { prefix: label, value: "" } : { prefix: label.slice(0, colon + 2), value: label.slice(colon + 2) };
}

function explain(statName, value, breakdown) {
    const final = parseFloat(value);
    const base = final - breakdown.reduce((sum, b) => sum + b.valueChange, 0);
    const steps = breakdown.map(b => `${b.source}: ${signed(b.valueChange)}`).join(" -> ");
    return `${statName}: ${base} -> ${steps} -> ${statName}: ${final}`;
}

function RollBreakdown({ label, breakdown }) {
    const { prefix, value } = splitLabel(label);
    const lines = prefix.split("\n");
    const statName = lines.at(-1).replace(":", "").trim();
    return (
        <span>
            {lines.map((line, i) => <span key={line}>{line}{i < lines.length - 1 && <br />}</span>)}
            {breakdown?.length ? (
                <OverlayTrigger placement="top" overlay={<Tooltip>{explain(statName, value, breakdown)}</Tooltip>}>
                    <span style={valueStyle}>{value}</span>
                </OverlayTrigger>
            ) : value}
        </span>
    );
}

export default RollBreakdown;
