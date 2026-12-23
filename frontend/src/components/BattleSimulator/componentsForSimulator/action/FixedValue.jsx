import { OverlayTrigger, Tooltip } from "react-bootstrap";

const pillStyle = {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: "100%", padding: "6px 12px", borderRadius: "999px",
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)",
    color: "#888", fontSize: "13px", userSelect: "none", cursor: "default",
};

//A value shown where a picker would be, with a hint for why it cannot be changed
function FixedValue({ hint, style, children }) {
    return (
        <OverlayTrigger overlay={<Tooltip>{hint}</Tooltip>}>
            <span style={{ ...pillStyle, ...style }}>{children}</span>
        </OverlayTrigger>
    );
}

export default FixedValue;
