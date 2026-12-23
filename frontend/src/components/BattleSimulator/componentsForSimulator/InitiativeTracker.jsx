import { useState } from "react";
import { diceModeLabel } from "../../../data/diceModes";
import { useHotkey } from "../../../hooks/useHotkey";
import { combatantsOf } from "../../../store/battle/combatants";
import { useBattleStore } from "../../../store/battleStore";
import { useRewindStore } from "../../../store/rewindStore";
import InitiativeOrder from "./initiative/InitiativeOrder";
import InitiativePicker from "./initiative/InitiativePicker";
import { buttonRowStyle, subStyle, titleStyle } from "./initiative/initiativeStyles";

const panelStyle = { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "8px", padding: "10px", textAlign: "left" };

const ticksOnTurnEnd = (c) => (c?.effects ?? []).some(e =>
    e.duration?.type === "decrement" || (e.duration?.type === "flatCheck" && e.slug.startsWith("persistent ")));

//A turn that changes nothing but the pointer is one click to redo, so it gets no step to go back to
function advanceTurn() {
    const { initiative: { order, turnIndex }, round, getCharByRef, nextTurn } = useBattleStore.getState();
    const { capture } = useRewindStore.getState();
    const leaving = order[turnIndex];
    if (turnIndex + 1 >= order.length) capture(`End of round ${round ?? 1}`);
    else if (ticksOnTurnEnd(getCharByRef(leaving))) capture(`End of ${leaving.name}'s turn`);
    nextTurn();
}

const NotRolled = ({ onRoll, disabled }) => (
    <>
        <div style={subStyle}>Roll to set the turn order from each combatant's Perception.</div>
        <button type="button" className="btn btn-sm btn-outline-info w-100" onClick={onRoll} disabled={disabled}>
            Roll Initiative
        </button>
    </>
);

const Rolled = ({ onRoll, onClear }) => (
    <>
        <div style={subStyle}>Drag to reorder · click a row to jump to that turn.</div>
        <InitiativeOrder />
        <div style={buttonRowStyle}>
            <button type="button" className="btn btn-sm btn-info flex-grow-1" onClick={advanceTurn} title="Shortcut: N">Next turn ▶</button>
            <button type="button" className="btn btn-sm btn-outline-light" onClick={onRoll} title="Re-roll initiative">↻</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClear} title="Clear initiative">✕</button>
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
        <div style={panelStyle}>
            <div className="d-flex justify-content-between align-items-center">
                <span style={titleStyle}>Initiative</span>
                <span style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.4)" }}>{diceModeLabel(diceMode)}</span>
            </div>
            {rolled ? <Rolled onRoll={roll} onClear={clearInitiative} /> : <NotRolled onRoll={roll} disabled={isEmpty} />}
            {picking && <InitiativePicker onClose={() => setPicking(false)} />}
        </div>
    );
}

export default InitiativeTracker;
