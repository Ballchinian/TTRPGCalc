import type { ReactNode, CSSProperties } from "react";
import Hint from "../../../utility/Hint";

interface FixedValueProps {
    hint: string;
    style?: CSSProperties;
    children: ReactNode;
}

const pillStyle: CSSProperties = {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: "100%", padding: "6px 12px", borderRadius: "999px",
    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)",
    color: "#999", fontSize: "13px", cursor: "default",
};

const FixedValue = ({ hint, style, children }: FixedValueProps) => (
    <Hint text={hint} style={{ ...pillStyle, ...style }}>{children}</Hint>
);

export default FixedValue;
