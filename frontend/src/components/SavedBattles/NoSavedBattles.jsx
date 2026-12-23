import { Button } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { EXAMPLE_PATH, SIMULATOR_PATH } from "./paths";

function NoSavedBattles() {
    const navigate = useNavigate();
    return (
        <div>
            <div className="fw-semibold mb-1">No saved battles yet</div>
            <div className="text-muted">
                Save one from <strong>Save Battle</strong> in the simulator, then rewind, change the
                one thing you are testing, and save that as a second battle. Tick two or more here and
                they line up in a table: damage per round, per action, and per combatant, all read
                against whichever you set as the baseline.
            </div>
            <div className="d-flex flex-wrap gap-2 mt-2">
                <Button variant="secondary" size="sm" onClick={() => navigate(SIMULATOR_PATH)}>
                    ↪ Go to the simulator
                </Button>
                <Button variant="outline-info" size="sm" onClick={() => navigate(EXAMPLE_PATH)}>
                    See an example battle
                </Button>
            </div>
        </div>
    );
}

export default NoSavedBattles;
