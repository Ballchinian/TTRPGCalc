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
            <p style={leadStyle}>Play a fight out one action at a time, with your own characters or the example ones.</p>
            <ol style={listStyle}>
                <li><strong>Add hero</strong> and <strong>Add enemy</strong> below bring in your saved characters.</li>
                <li><strong>Roll Initiative</strong> sets the turn order.</li>
                <li>Choose an action, click the card of whoever it targets, then <strong>Resolve Action</strong>.</li>
                <li><strong>Next turn</strong> moves on to whoever acts next.</li>
            </ol>
            <Button variant="success" size="sm" className="mt-3" onClick={loadExampleBattle}>Use the example fight</Button>
        </div>
    );
}

export default EmptyBoard;
