import type { CSSProperties } from "react";
const HINT = "Toggle off-guard on this creature - e.g. when it's flanked, or for any manual off-guard (-2 circumstance AC).";
const boxStyle = (isOffGuard: boolean): CSSProperties => ({
    marginTop: "10px", padding: "4px 6px", borderRadius: "6px",
    background: isOffGuard ? "rgba(255,100,100,0.15)" : "rgba(255,255,255,0.05)",
    border: `1px solid ${isOffGuard ? "rgba(255,100,100,0.4)" : "rgba(255,255,255,0.1)"}`,
});
const labelStyle = (isOffGuard: boolean): CSSProperties => ({
    display: "flex", alignItems: "center", gap: "6px", cursor: "pointer",
    fontSize: "12px", color: isOffGuard ? "#f08080" : "#aaa",
});

const OffGuardBox = ({ isOffGuard, onToggle }: { isOffGuard: boolean; onToggle: () => void }) => (
    <div style={boxStyle(isOffGuard)}>
        <label title={HINT} style={labelStyle(isOffGuard)}>
            <input type="checkbox" checked={isOffGuard} onChange={onToggle} style={{ accentColor: "var(--app-alert)" }} />
            Off-Guard (flank / manual)
        </label>
    </div>
);

export default OffGuardBox;
