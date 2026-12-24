import type { CSSProperties } from "react";
import { Button } from "react-bootstrap";
import { loadExampleBattle } from "../../Example/loadExampleBattle";

const panelStyle: CSSProperties = { maxWidth: "620px", padding: "16px 20px", marginBottom: "10px" };
const leadStyle: CSSProperties = { color: "var(--app-soft)", fontSize: "0.9rem", marginBottom: "10px" };
const listStyle: CSSProperties = { color: "var(--app-muted)", fontSize: "0.85rem", paddingLeft: "20px", marginBottom: 0 };

function EmptyBoard() {
    return (
        <div className="inset-panel" style={panelStyle}>
            <h5 className="text-white">Nothing on the board yet</h5>
            <p style={leadStyle}>
                Put both sides on the board, then ask which of two actions deals more damage on average, or play the
                fight out one action at a time.
            </p>
            <ol style={listStyle}>
                <li><strong>Add Hero</strong> and <strong>Add Foe</strong> below put your saved characters on the board.</li>
                <li><strong>Roll Initiative</strong> sets the turn order, or pick who acts with <strong>Select Active Character</strong>.</li>
                <li><strong>Is it worth it?</strong> compares two actions, such as Fear against Fireball, before you commit to one.</li>
                <li>To play it out, choose an action, click a target's card, then <strong>Resolve Action</strong>. <strong>End Round</strong> ticks every duration.</li>
            </ol>
            <Button variant="success" size="sm" className="mt-3" onClick={loadExampleBattle}>Use the example fight</Button>
        </div>
    );
}

export default EmptyBoard;
