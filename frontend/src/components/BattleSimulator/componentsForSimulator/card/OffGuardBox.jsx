function OffGuardBox({ card }) {
    return (
        <div
            style={{
                marginTop: "10px", padding: "4px 6px", borderRadius: "6px",
                background: card.isOffGuard ? "rgba(255,100,100,0.15)" : "rgba(255,255,255,0.05)",
                border: `1px solid ${card.isOffGuard ? "rgba(255,100,100,0.4)" : "rgba(255,255,255,0.1)"}`,
            }}
        >
            <div
                onClick={card.handleOffGuardToggle}
                title="Toggle off-guard on this creature - e.g. when it's flanked, or for any manual off-guard (-2 circumstance AC)."
                style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", userSelect: "none" }}
            >
                <div style={{
                    width: "14px", height: "14px", borderRadius: "3px", flexShrink: 0,
                    background: card.isOffGuard ? "var(--app-alert)" : "transparent",
                    border: `2px solid ${card.isOffGuard ? "var(--app-alert)" : "#888"}`,
                }} />
                <span style={{ fontSize: "12px", color: card.isOffGuard ? "var(--app-alert)" : "#aaa" }}>Off-Guard (flank / manual)</span>
            </div>
        </div>
    );
}

export default OffGuardBox;
