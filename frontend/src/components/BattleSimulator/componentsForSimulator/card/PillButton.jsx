//Extra props go to the span, which is how an OverlayTrigger attaches its tooltip to one
function PillButton({ selected, disabled, onSelect, children, ...rest }) {
    return (
        <span
            {...rest}
            role="button"
            tabIndex={disabled ? -1 : 0}
            onClick={() => { if (!disabled) onSelect(); }}
            onKeyDown={e => { if (!disabled && (e.key === "Enter" || e.key === " ")) onSelect(); }}
            style={{
                cursor: disabled ? "not-allowed" : "pointer",
                userSelect: "none", fontSize: "11px",
                padding: "2px 7px", borderRadius: "999px",
                opacity: disabled ? 0.35 : 1,
                background: selected ? "#6c757d" : "#333",
                color: selected ? "white" : "#aaa",
                border: `1px solid ${selected ? "#6c757d" : "#555"}`,
            }}
        >
            {children}
        </span>
    );
}

export default PillButton;
