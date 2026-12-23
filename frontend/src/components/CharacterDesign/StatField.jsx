import { Form, OverlayTrigger, Tooltip } from "react-bootstrap";
import { STAT_LABELS, STAT_TOOLTIPS } from "./statText";

//A stat no proficiency builds, so it is always typed
function StatField({ stat, value, onChange, error }) {
    const label = STAT_LABELS[stat];
    const tooltip = STAT_TOOLTIPS[stat];
    return (
        <div>
            <p style={{ marginBottom: "4px" }}>
                <OverlayTrigger placement="top" overlay={<Tooltip>{tooltip}</Tooltip>}>
                    <span style={{ borderBottom: "1px dotted currentColor", cursor: "help" }}>{label}</span>
                </OverlayTrigger>
            </p>
            <Form.Control type="number" name={stat} value={value ?? 0} onChange={onChange} />
            {error && (<div className="text-danger">{error}</div>)}
        </div>
    );
}

export default StatField;
