import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "react-bootstrap";
import { useRecapStore, describeDroppedRounds } from "../../../store/recapStore";
import { useBattleStore } from "../../../store/battleStore";
import { summarizeSession } from "../../Recap/recapSummary";
import SaveBattleModal from "./SaveBattleModal";

const RECAP_PATH = "/battle-calculator/battle-simulator/recap";

const summaryStyle = { fontSize: "0.8em" };

/*
    At-a-glance figures only. The reading itself lives on the recap route, which has the width for
    it; this stays in the left column for the "how is the fight going" glance and the save button.
*/
function RecapPanel() {
    const navigate = useNavigate();
    const [showSave, setShowSave] = useState(false);

    const recapHistory = useRecapStore(state => state.recapHistory);
    const droppedRounds = useRecapStore(state => state.droppedRounds);
    //Reactive: only allow saving once there's at least one combatant to save
    const hasBattle = useBattleStore(state => (state.parties.heroes.length + state.parties.foes.length) > 0);

    const session = useMemo(() => summarizeSession(recapHistory), [recapHistory]);
    const { roundCount, actionCount, totalDamage, topCondition } = session;
    const droppedNotice = describeDroppedRounds(droppedRounds);

    return (
        <>
            <div className="border border-secondary rounded p-2 mb-2">
                <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className="fw-semibold">Recap</span>
                    <span className="text-muted" style={summaryStyle}>
                        {roundCount === 0 ? "nothing yet" : `${roundCount} rnd, ${actionCount} act`}
                    </span>
                </div>

                {roundCount > 0 && (
                    <div className="text-muted mb-2" style={summaryStyle}>
                        <div>{totalDamage} damage dealt</div>
                        {topCondition && (
                            <div className={topCondition[1] > 0 ? "text-success" : "text-danger"}>
                                {topCondition[0]}: {topCondition[1] > 0 ? "+" : ""}{topCondition[1]} dmg
                            </div>
                        )}
                    </div>
                )}

                {droppedNotice && (
                    <div className="text-warning mb-2" style={summaryStyle}>
                        {droppedNotice} no longer kept
                    </div>
                )}

                <Button variant="outline-info" size="sm" className="w-100 mb-1" onClick={() => navigate(RECAP_PATH)}>
                    Open Full Recap
                </Button>
                <Button variant="success" size="sm" className="w-100" onClick={() => setShowSave(true)} disabled={!hasBattle}>
                    Save Battle
                </Button>
            </div>

            <SaveBattleModal show={showSave} onHide={() => setShowSave(false)} onSaved={() => setShowSave(false)} />
        </>
    );
}

export default RecapPanel;
