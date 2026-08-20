import { OverlayTrigger, Tooltip } from "react-bootstrap";

const noteStyle = { borderBottom: "1px dotted rgba(200,200,255,0.6)", cursor: "help", fontStyle: "italic" };

export const SUPPRESSED_PERCENT_REASON =
    "A share of total damage is only meaningful against expected damage, so it is shown in Average dice mode only. " +
    "These results came from rolled or chosen outcomes, which are a single sample rather than an average.";

/*
    Stands in the place a percentage would have been. The percentage used to be dropped silently,
    which reads as a missing number rather than a deliberate one.
*/
function SuppressedPercent() {
    return (
        <OverlayTrigger placement="top" overlay={<Tooltip id="tt-pct-suppressed">{SUPPRESSED_PERCENT_REASON}</Tooltip>}>
            <span className="text-muted ms-1" style={noteStyle}>(% needs avg mode)</span>
        </OverlayTrigger>
    );
}

export default SuppressedPercent;
