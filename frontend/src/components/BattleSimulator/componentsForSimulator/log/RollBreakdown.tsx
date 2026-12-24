import type { CSSProperties } from "react";
import { effectLabel } from "../../../../data/effectNames";
import Hint from "../../../utility/Hint";
import type { StatChange } from "../../../../../../backend/types/combatant.ts";

const valueStyle: CSSProperties = { borderBottom: "1px dotted rgba(255,255,255,0.6)" };
const signed = (n: number) => (n >= 0 ? `+${n}` : n);

function splitLabel(label: string) {
    const colon = label.lastIndexOf(": ");
    return colon < 0 ? { prefix: label, value: "" } : { prefix: label.slice(0, colon + 2), value: label.slice(colon + 2) };
}

function explain(statName: string, value: string, breakdown: StatChange[]) {
    const final = parseFloat(value);
    const base = final - breakdown.reduce((sum, b) => sum + b.valueChange, 0);
    const steps = breakdown.map(b => `${effectLabel(b.source)}: ${signed(b.valueChange)}`).join(" -> ");
    return `${statName}: ${base} -> ${steps} -> ${statName}: ${final}`;
}

function RollBreakdown({ label, breakdown }: { label: string; breakdown?: StatChange[] }) {
    const { prefix, value } = splitLabel(label);
    const lines = prefix.split("\n");
    const statName = (lines.at(-1) ?? "").replace(":", "").trim();
    return (
        <span>
            {lines.map((line, i) => <span key={line}>{line}{i < lines.length - 1 && <br />}</span>)}
            {breakdown?.length ? (
                <Hint text={explain(statName, value, breakdown)} style={valueStyle}>{value}</Hint>
            ) : value}
        </span>
    );
}

export default RollBreakdown;
