import type { CSSProperties } from "react";
import { rankLabel } from "../../../../data/spellRanks";
import { poolIsEmpty, slotRanks } from "../../../../utils/resources";
import PlainButton from "../../../utility/PlainButton";
import Tip from "../../../utility/Tip";
import type { ResourcePool } from "../../../../utils/resources";

interface ResourcePillProps {
    hint: string;
    symbol: string;
    current?: number;
    max?: number;
    onRefill: () => void;
}

interface ResourcePillsProps {
    pool?: ResourcePool | null;
    onRefill: () => void;
}

const rowStyle: CSSProperties = { display: "flex", flexWrap: "wrap", gap: "4px", justifyContent: "center", marginTop: "8px" };
const pillStyle: CSSProperties = { fontSize: "11px", padding: "1px 6px", borderRadius: "999px", background: "rgba(120,170,255,0.18)", border: "1px solid rgba(120,170,255,0.45)", whiteSpace: "nowrap" };
const spentPillStyle: CSSProperties = { ...pillStyle, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", fontStyle: "italic" };

const ResourcePill = ({ hint, symbol, current = 0, max = 0, onRefill }: ResourcePillProps) => (
    <Tip text={`${hint} left. Click to restore everything to full.`}>
        <PlainButton style={current > 0 ? pillStyle : spentPillStyle} onClick={onRefill}>{symbol} {current}/{max}</PlainButton>
    </Tip>
);

function ResourcePills({ pool, onRefill }: ResourcePillsProps) {
    if (!pool || poolIsEmpty(pool)) return null;
    return (
        <div style={rowStyle}>
            {pool.focus?.max > 0 && <ResourcePill hint="Focus points" symbol="✦" {...pool.focus} onRefill={onRefill} />}
            {slotRanks(pool).map(rank => (
                <ResourcePill key={rank} hint={`${rankLabel(rank)}-rank slots`} symbol={rankLabel(rank)} {...pool.slots[rank]} onRefill={onRefill} />
            ))}
        </div>
    );
}

export default ResourcePills;
