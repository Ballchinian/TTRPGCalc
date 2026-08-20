import { useNavigate } from "react-router-dom";
import { Button } from "react-bootstrap";

/*
    Shown until someone is on the board. Ordered rather than listed: nothing else in the simulator
    responds until a character is added, so that step comes first and the rest is what it unlocks.

    The example is offered last rather than first: reading a finished fight answers "what is this
    for", which is only worth asking once the four steps have said what the buttons do.
*/

const panelStyle = {
    maxWidth: "620px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: "8px",
    padding: "16px 20px",
    marginBottom: "10px",
};
const leadStyle = { color: "rgba(255,255,255,0.75)", fontSize: "0.9rem", marginBottom: "10px" };
const listStyle = { color: "rgba(255,255,255,0.6)", fontSize: "0.85rem", paddingLeft: "20px", marginBottom: 0 };

function EmptyBoard() {
    const navigate = useNavigate();

    return (
        <div style={panelStyle}>
            <h5 className="text-white">Nothing on the board yet</h5>
            <p style={leadStyle}>
                Resolve a fight one action at a time and the recap keeps what each one was worth, down to how much
                damage a single condition bought. Run it again with one thing changed and the two can be compared.
            </p>
            <ol style={listStyle}>
                <li><strong>Add Hero</strong> and <strong>Add Foe</strong> below put your saved characters on the board.</li>
                <li><strong>Roll Initiative</strong> sets the turn order, or pick who acts with <strong>Select Active Character</strong>.</li>
                <li>Choose an action, click a target's card, then <strong>Resolve Action</strong>.</li>
                <li><strong>End Round</strong> ticks every duration, and <strong>Open Full Recap</strong> shows what the round was worth.</li>
            </ol>
            <Button variant="outline-info" size="sm" className="mt-3" onClick={() => navigate("/example-battle")}>
                Or read a fight that has already been run
            </Button>
        </div>
    );
}

export default EmptyBoard;
