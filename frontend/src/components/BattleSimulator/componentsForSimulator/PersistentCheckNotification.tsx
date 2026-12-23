import type { CSSProperties } from "react";
import { useBattleStore } from "../../../store/battleStore";
import SmallButton from "../../utility/SmallButton";
import PromptPanel from "./PromptPanel";

const rowStyle: CSSProperties = {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "5px 0", borderTop: "1px solid rgba(255,255,255,0.07)",
};
const nameStyle: CSSProperties = { color: "white", fontSize: "13px" };
const detailStyle: CSSProperties = { color: "var(--app-muted)", fontSize: "13px" };
const resultStyle: CSSProperties = { fontWeight: "600", fontSize: "13px", marginLeft: "12px" };

function PersistentCheckNotification() {
    const results = useBattleStore(state => state.persistCheckResults);
    const clear = useBattleStore(state => state.clearPersistChecks);

    if (!results?.length) return null;

    return (
        <PromptPanel
            layer={1051} borderColor="rgba(200,120,255,0.4)" titleColor="rgba(200,120,255,0.9)"
            title="Flat Check - Persistent Damage" subtitle="Each persistent condition rolled to recover."
        >
            {results.map((r) => (
                <div key={`${r.charName} ${r.effectName}`} style={rowStyle}>
                    <div>
                        <span style={nameStyle}>{r.charName}</span>
                        <span style={detailStyle}>{": "}{r.effectName} ({r.amount} {r.damageType})</span>
                    </div>
                    <span style={{ ...resultStyle, color: r.recovered ? "var(--app-success)" : "var(--app-danger)" }}>
                        {r.roll} vs DC {r.dc ?? 15} - {r.recovered ? "Recovered" : "Failed"}
                    </span>
                </div>
            ))}
            <div className="d-grid mt-2"><SmallButton onClick={clear}>Dismiss</SmallButton></div>
        </PromptPanel>
    );
}

export default PersistentCheckNotification;
