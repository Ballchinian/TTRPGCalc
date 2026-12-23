import type { CSSProperties } from "react";
import PlainButton from "./PlainButton";

interface PipProps {
    lit: boolean;
    compact?: boolean;
    label: string;
    onClick: () => void;
}

const squareStyle = (lit: boolean, compact?: boolean): CSSProperties => ({
    display: "block", width: compact ? "13px" : "20px", height: compact ? "13px" : "20px",
    margin: "auto", backgroundColor: lit ? "limegreen" : "gray",
});

const Pip = ({ lit, compact, label, onClick }: PipProps) => (
    <PlainButton aria-label={label} style={compact ? undefined : { padding: "5px" }} onClick={onClick}>
        <span style={squareStyle(lit, compact)} />
    </PlainButton>
);

export default Pip;
