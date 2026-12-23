import type { CSSProperties } from "react";
import { Card } from "react-bootstrap";
import { useBattleStore } from "../../../store/battleStore";
import { applyPendingAction } from "../../../utils/turn/applyPendingAction";
import LogText from "./log/LogText";
import OutcomeList from "./log/OutcomeList";
import RollBreakdown from "./log/RollBreakdown";
import type { LogLine as Line } from "../../../../../backend/modules/resolveActionHelper/logFormatter.ts";
import type { Outcome } from "../../../../../backend/data/outcomeDefs.ts";

const cardStyle: CSSProperties = {
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
};
const headerStyle: CSSProperties = { color: "white", marginBottom: "12px" };
const emptyStyle: CSSProperties = { color: "var(--app-muted)", textAlign: "center", fontSize: "13px" };
const rollStyle: CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: "4px",
    fontSize: "12px",
    color: "var(--app-muted)",
    padding: "0 2px",
};
const bodyStyle: CSSProperties = {
    backgroundColor: "rgba(0,0,0,0.2)",
    padding: "8px 10px",
    borderRadius: "6px",
    border: "1px solid rgba(255,255,255,0.05)",
    whiteSpace: "pre-line",
    color: "white",
    fontSize: "13px",
    textAlign: "center",
};

function LogLine({ line, isLast }: { line: Line; isLast: boolean }) {
    const choosing = useBattleStore(state => state.pendingAction?.mode === "choose");
    const choose = line.isChoosePending && choosing ? (outcome: Outcome) => applyPendingAction(outcome, line.targetId) : undefined;
    return (
        <div style={{ marginBottom: isLast ? 0 : "10px" }}>
            {line.roll && (
                <div style={rollStyle}>
                    <RollBreakdown label={line.roll.left.label} breakdown={line.roll.left.breakdown} />
                    <RollBreakdown label={line.roll.right.label} breakdown={line.roll.right.breakdown} />
                </div>
            )}
            <div style={bodyStyle}>
                {line.name}:{" "}
                {line.bodyParts ? <LogText parts={line.bodyParts} /> : line.body}
            </div>
            {line.outcomes && <OutcomeList outcomes={line.outcomes} onChoose={choose} />}
        </div>
    );
}

function CombatLog() {
    const lines = useBattleStore(state => state.log?.lines) ?? [];
    return (
        <Card style={cardStyle}>
            <Card.Body>
                <h5 className="text-center" style={headerStyle}>Combat Log</h5>
                {lines.length === 0 && (
                    <div style={emptyStyle}>
                        The last resolved action shows up here: what it rolled against, what it dealt,
                        and every outcome it could have had.
                    </div>
                )}
                <div aria-live="polite">
                    {lines.map((line, i) => <LogLine key={i} line={line} isLast={i === lines.length - 1} />)}
                </div>
            </Card.Body>
        </Card>
    );
}

export default CombatLog;
