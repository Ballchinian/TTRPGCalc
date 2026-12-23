import { useState } from "react";
import { combatantsOf } from "../../../../store/battle/combatants";
import { useBattleStore } from "../../../../store/battleStore";

//About eight rows, so a long order cannot push the panels below it off the screen
const listStyle = { maxHeight: "220px", overflowY: "auto" };
const handleStyle = { cursor: "grab", opacity: 0.5, fontSize: "0.8rem" };
const numberStyle = { width: "16px", color: "rgba(255,255,255,0.4)" };
const totalStyle = { marginLeft: "auto", fontVariantNumeric: "tabular-nums", color: "rgba(255,255,255,0.6)", fontSize: "0.78rem" };
const rowStyle = (isCurrent, status) => ({
    display: "flex", alignItems: "center", gap: "6px", padding: "4px 6px", borderRadius: "5px",
    fontSize: "0.82rem", marginBottom: "3px", userSelect: "none",
    background: isCurrent ? "rgba(90,150,220,0.25)" : "transparent",
    border: isCurrent ? "1px solid rgba(120,170,230,0.6)" : "1px solid transparent",
    opacity: { missing: 0.35, down: 0.5 }[status] ?? 1,
    textDecoration: status === "up" ? "none" : "line-through",
    cursor: status === "missing" ? "default" : "pointer",
});
const ROW_TITLES = { missing: "Removed from the battle - reroll to refresh", down: "Down", up: "" };

const signed = (n) => `${n >= 0 ? "+" : ""}${n}`;

function statusOf(live) {
    if (!live) return "missing";
    return (live.stats?.currentHealth ?? 1) <= 0 ? "down" : "up";
}

function InitiativeRow({ entry, position, isCurrent, status, onSelect, ...dragProps }) {
    return (
        <div
            {...dragProps}
            draggable={status !== "missing"}
            onClick={() => { if (status !== "missing") onSelect(); }}
            style={rowStyle(isCurrent, status)}
            title={ROW_TITLES[status]}
        >
            <span style={handleStyle}>≡</span>
            <span style={numberStyle}>{position}</span>
            {isCurrent && <span style={{ color: "rgba(120,180,240,0.95)" }}>▶</span>}
            <span>{entry.name}</span>
            <span style={totalStyle}>
                {entry.roll != null ? `${entry.roll}+${entry.perception} = ${entry.total}` : `Per ${signed(entry.perception)}`}
            </span>
        </div>
    );
}

function InitiativeOrder() {
    const { order, turnIndex } = useBattleStore(s => s.initiative);
    const parties = useBattleStore(s => s.parties);
    const reorderInitiative = useBattleStore(s => s.reorderInitiative);
    const setCurrentTurn = useBattleStore(s => s.setCurrentTurn);
    const [dragIndex, setDragIndex] = useState(null);

    const dropOn = (index) => {
        if (dragIndex !== null && dragIndex !== index) reorderInitiative(dragIndex, index);
        setDragIndex(null);
    };

    return (
        <div style={listStyle}>
            {order.map((entry, i) => (
                <InitiativeRow
                    key={entry.id}
                    entry={entry}
                    position={i + 1}
                    isCurrent={i === turnIndex}
                    status={statusOf(combatantsOf(parties).find(c => c.id === entry.id))}
                    onSelect={() => setCurrentTurn(i)}
                    onDragStart={() => setDragIndex(i)}
                    onDragOver={e => e.preventDefault()}
                    onDrop={() => dropOn(i)}
                />
            ))}
        </div>
    );
}

export default InitiativeOrder;
