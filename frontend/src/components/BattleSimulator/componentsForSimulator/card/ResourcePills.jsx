import { Tooltip } from "react-bootstrap";
import { rankLabel } from "../../../../data/spellRanks";
import { poolIsEmpty, slotRanks } from "../../../../utils/resources";
import PlainButton from "../../../utility/PlainButton";
import Tip from "../../../utility/Tip";

const rowStyle = { display: "flex", flexWrap: "wrap", gap: "4px", justifyContent: "center", marginTop: "8px" };
const pillStyle = { fontSize: "11px", padding: "1px 6px", borderRadius: "999px", background: "rgba(120,170,255,0.18)", border: "1px solid rgba(120,170,255,0.45)", whiteSpace: "nowrap" };
const spentPillStyle = { ...pillStyle, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", fontStyle: "italic" };

const ResourcePill = ({ hint, symbol, current, max, onRefill }) => (
    <Tip overlay={<Tooltip>{hint} left. Click to restore everything to full.</Tooltip>}>
        <PlainButton style={current > 0 ? pillStyle : spentPillStyle} onClick={onRefill}>{symbol} {current}/{max}</PlainButton>
    </Tip>
);

function ResourcePills({ pool, onRefill }) {
    if (poolIsEmpty(pool)) return null;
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
