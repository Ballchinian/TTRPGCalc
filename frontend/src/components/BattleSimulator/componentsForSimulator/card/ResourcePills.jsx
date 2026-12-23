import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { rankLabel } from "../../../../data/spellRanks";
import { poolIsEmpty, slotRanks } from "../../../../utils/resources";

const resourceRowStyle = { display: "flex", flexWrap: "wrap", gap: "4px", justifyContent: "center", marginTop: "8px" };
const resourcePillStyle = { fontSize: "11px", padding: "1px 6px", borderRadius: "999px", background: "rgba(120,170,255,0.18)", border: "1px solid rgba(120,170,255,0.45)", whiteSpace: "nowrap" };
const spentPillStyle = { ...resourcePillStyle, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", opacity: 0.5 };

//Nothing recorded on the sheet means nothing to show, and nothing blocking a cast either
function ResourcePills({ pool, onRefill }) {
    if (poolIsEmpty(pool)) return null;
    return (
        <div style={resourceRowStyle} onClick={e => e.stopPropagation()}>
            {pool.focus?.max > 0 && (
                <OverlayTrigger placement="top" overlay={<Tooltip>Focus points left. Click to restore everything to full.</Tooltip>}>
                    <span style={pool.focus.current > 0 ? resourcePillStyle : spentPillStyle} role="button" onClick={onRefill}>
                        ✦ {pool.focus.current}/{pool.focus.max}
                    </span>
                </OverlayTrigger>
            )}
            {slotRanks(pool).map(rank => (
                <OverlayTrigger key={rank} placement="top" overlay={<Tooltip>{rankLabel(rank)}-rank slots left. Click to restore everything to full.</Tooltip>}>
                    <span style={pool.slots[rank].current > 0 ? resourcePillStyle : spentPillStyle} role="button" onClick={onRefill}>
                        {rankLabel(rank)} {pool.slots[rank].current}/{pool.slots[rank].max}
                    </span>
                </OverlayTrigger>
            ))}
        </div>
    );
}

export default ResourcePills;
