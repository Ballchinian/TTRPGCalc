import { useState } from "react";
import { combatantsOf } from "../../../../store/battle/combatants";
import { initiativeEntry } from "../../../../store/battle/initiativeSlice";
import { useBattleStore } from "../../../../store/battleStore";
import { buttonRowStyle, subStyle, titleStyle } from "./initiativeStyles";

const overlayStyle = { position: "fixed", top: "20px", left: "50%", transform: "translateX(-50%)", zIndex: 1055, backgroundColor: "var(--app-panel)", border: "1px solid rgba(120,160,220,0.5)", borderRadius: "8px", padding: "14px 16px", minWidth: "340px", maxWidth: "460px", boxShadow: "0 4px 20px rgba(0,0,0,0.6)" };

const Picked = ({ entries }) => (
    <div style={{ fontSize: "0.8rem", marginBottom: "8px" }}>
        {entries.map((p, i) => <div key={p.id} style={{ color: "rgba(255,255,255,0.75)" }}>{i + 1}. {p.name}</div>)}
    </div>
);

function InitiativePicker({ onClose }) {
    const parties = useBattleStore(s => s.parties);
    const rollInitiative = useBattleStore(s => s.rollInitiative);
    const setInitiativeOrder = useBattleStore(s => s.setInitiativeOrder);
    const [picked, setPicked] = useState([]);

    const everyone = combatantsOf(parties);
    const unpicked = everyone.filter(c => !picked.some(p => p.id === c.id));

    const roll = (mode) => { onClose(); rollInitiative(mode); };
    const pick = (c) => {
        const next = [...picked, initiativeEntry(c)];
        setPicked(next);
        if (next.length < everyone.length) return;
        setInitiativeOrder(next);
        onClose();
    };

    return (
        <div style={overlayStyle}>
            <div style={{ ...titleStyle, color: "rgba(150,190,240,0.95)" }}>Choose initiative order</div>
            <div style={subStyle}>Pick each combatant in turn order ({picked.length}/{everyone.length}). Or switch method:</div>
            <div className="d-flex gap-2 mb-2">
                <button type="button" className="btn btn-sm btn-outline-info" onClick={() => roll("avg")}>Use Avg order</button>
                <button type="button" className="btn btn-sm btn-outline-info" onClick={() => roll("luck")}>Use Luck order</button>
            </div>
            {picked.length > 0 && <Picked entries={picked} />}
            <div className="d-flex flex-wrap gap-2">
                {unpicked.map(c => (
                    <button key={c.id} type="button" className="btn btn-sm btn-outline-light" onClick={() => pick(c)}>
                        {c.name} <span style={{ opacity: 0.5 }}>({c.stats?.perception >= 0 ? "+" : ""}{c.stats?.perception ?? 0})</span>
                    </button>
                ))}
            </div>
            <div style={buttonRowStyle}>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClose}>Cancel</button>
            </div>
        </div>
    );
}

export default InitiativePicker;
