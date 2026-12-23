import { useState, type ComponentProps, type CSSProperties } from "react";
import { combatantsOf } from "../../../../store/battle/combatants";
import { useBattleStore } from "../../../../store/battleStore";
import PlainButton from "../../../utility/PlainButton";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";
import type { InitiativeEntry } from "../../../../store/battle/battleState";

type Status = "missing" | "down" | "up";

interface MoveProps {
    onEarlier?: () => void;
    onLater?: () => void;
}

interface InitiativeRowProps extends MoveProps, Omit<ComponentProps<"li">, "onSelect"> {
    entry: InitiativeEntry;
    position: number;
    isCurrent: boolean;
    status: Status;
    onSelect: () => void;
}

const listStyle: CSSProperties = { maxHeight: "260px", overflowY: "auto", listStyle: "none", margin: 0, padding: 0 };
const numberStyle: CSSProperties = { width: "16px", color: "var(--app-muted)" };
const selectStyle: CSSProperties = { display: "flex", alignItems: "center", gap: "6px", flexGrow: 1, textAlign: "left", textDecoration: "inherit" };
const totalStyle: CSSProperties = { marginLeft: "auto", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: "var(--app-soft)", fontSize: "0.72rem" };
const OPACITY: Record<Status, number> = { missing: 0.35, down: 0.7, up: 1 };
const rowStyle = (isCurrent: boolean, status: Status): CSSProperties => ({
    display: "flex", alignItems: "center", gap: "6px", padding: "2px 4px", borderRadius: "5px",
    fontSize: "0.82rem", marginBottom: "3px", cursor: "grab",
    background: isCurrent ? "rgba(90,150,220,0.25)" : "transparent",
    border: isCurrent ? "1px solid rgba(120,170,230,0.6)" : "1px solid transparent",
    opacity: OPACITY[status],
    textDecoration: status === "up" ? "none" : "line-through",
});
const ROW_TITLES: Partial<Record<Status, string>> = { missing: "Removed from the battle - reroll to refresh", down: "Down" };

const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;

function statusOf(live: Combatant | undefined): Status {
    if (!live) return "missing";
    return (live.stats?.currentHealth ?? 1) <= 0 ? "down" : "up";
}

//WCAG 2.5.7: the order can be changed without dragging
const MoveButtons = ({ name, onEarlier, onLater }: MoveProps & { name: string }) => (
    <span className="d-flex">
        <PlainButton aria-label={`Move ${name} earlier`} disabled={!onEarlier} onClick={onEarlier}>▲</PlainButton>
        <PlainButton aria-label={`Move ${name} later`} disabled={!onLater} onClick={onLater}>▼</PlainButton>
    </span>
);

function InitiativeRow({ entry, position, isCurrent, status, onSelect, onEarlier, onLater, ...dragProps }: InitiativeRowProps) {
    return (
        <li {...dragProps} draggable={status !== "missing"} style={rowStyle(isCurrent, status)} title={ROW_TITLES[status]}>
            <span style={numberStyle}>{position}</span>
            <PlainButton style={selectStyle} disabled={status === "missing"} aria-current={isCurrent ? "step" : undefined} onClick={onSelect}>
                {isCurrent && <span style={{ color: "rgba(120,180,240,0.95)" }}>▶</span>}
                <span>{entry.name}</span>
                <span style={totalStyle}>
                    {entry.roll != null ? `${entry.roll}+${entry.perception} = ${entry.total}` : `Per ${signed(entry.perception)}`}
                </span>
            </PlainButton>
            <MoveButtons name={entry.name} onEarlier={onEarlier} onLater={onLater} />
        </li>
    );
}

function InitiativeOrder() {
    const { order, turnIndex } = useBattleStore(s => s.initiative);
    const parties = useBattleStore(s => s.parties);
    const reorderInitiative = useBattleStore(s => s.reorderInitiative);
    const setCurrentTurn = useBattleStore(s => s.setCurrentTurn);
    const [dragIndex, setDragIndex] = useState<number | null>(null);

    const dropOn = (index: number) => {
        if (dragIndex !== null && dragIndex !== index) reorderInitiative(dragIndex, index);
        setDragIndex(null);
    };

    return (
        <ol style={listStyle}>
            {order.map((entry, i) => (
                <InitiativeRow
                    key={entry.id}
                    entry={entry}
                    position={i + 1}
                    isCurrent={i === turnIndex}
                    status={statusOf(combatantsOf(parties).find(c => c.id === entry.id))}
                    onSelect={() => setCurrentTurn(i)}
                    onEarlier={i > 0 ? () => reorderInitiative(i, i - 1) : undefined}
                    onLater={i < order.length - 1 ? () => reorderInitiative(i, i + 1) : undefined}
                    onDragStart={() => setDragIndex(i)}
                    onDragOver={e => e.preventDefault()}
                    onDrop={() => dropOn(i)}
                />
            ))}
        </ol>
    );
}

export default InitiativeOrder;
