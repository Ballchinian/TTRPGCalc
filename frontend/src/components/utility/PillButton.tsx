import type { ComponentProps, CSSProperties } from "react";
import PlainButton from "./PlainButton";

interface PillButtonProps extends Omit<ComponentProps<"button">, "onSelect" | "onClick"> {
    selected?: boolean;
    onSelect: () => void;
}

const pillStyle = (selected?: boolean, disabled?: boolean): CSSProperties => ({
    cursor: disabled ? "not-allowed" : "pointer",
    fontSize: "11px", padding: "2px 7px", borderRadius: "999px",
    opacity: disabled ? 0.35 : 1,
    background: selected ? "#6c757d" : "#333",
    color: selected ? "white" : "#aaa",
    border: `1px solid ${selected ? "#6c757d" : "#555"}`,
});

//aria-disabled rather than disabled, so the tooltip saying why can still be reached
const PillButton = ({ selected, disabled, onSelect, ...rest }: PillButtonProps) => (
    <PlainButton
        {...rest} aria-pressed={!!selected} aria-disabled={!!disabled} style={pillStyle(selected, disabled)}
        onClick={() => { if (!disabled) onSelect(); }}
    />
);

export default PillButton;
