import { useState, type CSSProperties } from "react";
import { diceModeLabel } from "../../../data/diceModes";
import { useHotkey } from "../../../hooks/useHotkey";
import { combatantsOf } from "../../../store/battle/combatants";
import { useBattleStore } from "../../../store/battleStore";
import { useRewindStore } from "../../../store/rewindStore";
import InitiativeOrder from "./initiative/InitiativeOrder";
import InitiativePicker from "./initiative/InitiativePicker";
import type { Combatant } from "../../../../../backend/types/combatant.ts";

const subStyle: CSSProperties = { fontSize: "0.72rem", color: "var(--app-muted)", margin: "2px 0 8px" };

const ticksOnTurnEnd = (c: Combatant | null) => (c?.effects ?? []).some(e =>
    e.duration?.type === "decrement" || (e.duration?.type === "flatCheck" && e.slug.startsWith("persistent ")));

function advanceTurn() {
    const { initiative: { order, turnIndex }, round, getCharByRef, nextTurn } = useBattleStore.getState();
    const { capture } = useRewindStore.getState();
    const leaving = order[turnIndex];
    if (turnIndex + 1 >= order.length) capture(`End of round ${round ?? 1}`);
    else if (leaving && ticksOnTurnEnd(getCharByRef(leaving))) capture(`End of ${leaving.name}'s turn`);
    nextTurn();
}

const NotRolled = ({ onRoll, disabled }: { onRoll: () => void; disabled: boolean }) => (
    <>
        <div style={subStyle}>Roll to set the turn order from each combatant's Perception.</div>
        <button type="button" className="btn btn-sm btn-outline-info w-100" onClick={onRoll} disabled={disabled}>
            Roll Initiative
        </button>
    </>
);

const Rolled = ({ onRoll, onClear }: { onRoll: () => void; onClear: () => void }) => (
    <>
        <div style={subStyle}>Drag or use the arrows to reorder · click a name to jump to that turn.</div>
        <InitiativeOrder />
        <div className="d-flex flex-wrap gap-2 mt-2">
            <button type="button" className="btn btn-sm btn-info flex-grow-1" onClick={advanceTurn} title="Shortcut: N">Next turn ▶</button>
            <button type="button" className="btn btn-sm btn-outline-light" onClick={onRoll} title="Re-roll initiative" aria-label="Re-roll initiative">↻</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClear} title="Clear initiative" aria-label="Clear initiative">✕</button>
        </div>
    </>
);

function InitiativeTracker() {
    const rolled = useBattleStore(s => s.initiative.order.length > 0);
    const diceMode = useBattleStore(s => s.settings.diceMode);
    const isEmpty = useBattleStore(s => combatantsOf(s.parties).length === 0);
    const rollInitiative = useBattleStore(s => s.rollInitiative);
    const clearInitiative = useBattleStore(s => s.clearInitiative);
    const [picking, setPicking] = useState(false);

    useHotkey("n", advanceTurn, rolled && !picking);
    const roll = () => {
        if (diceMode === "choose") setPicking(true);
        else rollInitiative(diceMode);
    };

    return (
        <div className="inset-panel text-start" style={{ padding: "10px" }}>
            <div className="d-flex justify-content-between align-items-center">
                <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>Initiative</span>
                <span style={{ fontSize: "0.7rem", color: "var(--app-muted)" }}>{diceModeLabel(diceMode)}</span>
            </div>
            {rolled ? <Rolled onRoll={roll} onClear={clearInitiative} /> : <NotRolled onRoll={roll} disabled={isEmpty} />}
            {picking && <InitiativePicker onClose={() => setPicking(false)} />}
        </div>
    );
}

export default InitiativeTracker;
