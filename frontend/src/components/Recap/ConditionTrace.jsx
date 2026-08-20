import { useMemo } from "react";
import { Modal, Button, Table } from "react-bootstrap";
import { traceCondition } from "./recapConditions";
import { neutralOrigin } from "../../data/conditionOrigins";

const smallStyle = { fontSize: "0.85em" };

function roundsLine(roundsChanged) {
    if (roundsChanged.length === 0) return "It never changed a result.";
    if (roundsChanged.length === 1) return `It changed a result in round ${roundsChanged[0]}.`;
    return `It changed a result in rounds ${roundsChanged.join(", ")}.`;
}

function originLine(trace) {
    //A neutral origin is a real answer, so it is named rather than reported as nothing recorded
    const neutral = neutralOrigin(trace.neutralOrigin);
    const who = trace.appliedBy?.name ?? (neutral ? neutral.label.toLowerCase() : "an unrecorded source");
    const round = trace.appliedRound !== null ? `round ${trace.appliedRound}` : "an unrecorded round";
    const action = trace.appliedByAction ? ` with ${trace.appliedByAction}` : "";
    const on = trace.onName ? ` on ${trace.onName}` : "";
    return `Applied by ${who} in ${round}${action}${on}.`;
}

/*
    One condition application end to end. Opened by clicking a condition anywhere it is listed by
    instance, which is the only key that keeps two castings of the same spell apart.
*/
function ConditionTrace({ recapHistory, instanceKey, onHide }) {
    const trace = useMemo(() => traceCondition(recapHistory, instanceKey), [recapHistory, instanceKey]);

    return (
        <Modal show={!!instanceKey} onHide={onHide} size="lg" scrollable>
            <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                <Modal.Title className="text-capitalize">
                    {trace ? `${trace.conditionName}${trace.level > 1 ? ` ${trace.level}` : ""}` : "Condition"}
                </Modal.Title>
            </Modal.Header>
            <Modal.Body className="bg-dark text-white">
                {!trace
                    ? <p className="text-muted">Nothing recorded for this condition.</p>
                    : <>
                        <p className="mb-1">{originLine(trace)}</p>
                        <p className="text-muted" style={smallStyle}>
                            {roundsLine(trace.roundsChanged)} Nothing records a condition being removed, so this is
                            what it was still doing, not how long it was on.
                        </p>

                        {trace.pooled && (
                            <p className="text-warning" style={smallStyle}>
                                No source was recorded for this one, so every application of {trace.conditionName} is
                                pooled together here.
                            </p>
                        )}

                        <div className="d-flex gap-4 my-3">
                            <div><div className="text-muted" style={smallStyle}>Damage added</div><div className="fs-5 text-success">{trace.worth}</div></div>
                            <div><div className="text-muted" style={smallStyle}>Damage removed</div><div className="fs-5 text-danger">{trace.prevented}</div></div>
                            <div><div className="text-muted" style={smallStyle}>Net</div><div className="fs-5">{trace.net > 0 ? "+" : ""}{trace.net}</div></div>
                        </div>

                        {trace.timeline.length === 0
                            ? <p className="text-muted">It modified no action in the rounds still held in this recap.</p>
                            : <Table variant="dark" size="sm" responsive className="align-middle" style={smallStyle}>
                                <thead>
                                    <tr>
                                        <th>Round</th>
                                        <th>Action</th>
                                        <th>Against</th>
                                        <th className="text-end">Worth</th>
                                        <th className="text-end">Running</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {trace.timeline.map((e, i) => (
                                        <tr key={i}>
                                            <td>{e.round}</td>
                                            <td>{e.actorName} - {e.actionName}</td>
                                            <td>{e.targetName}</td>
                                            <td className={`text-end ${e.damageGain >= 0 ? "text-success" : "text-danger"}`}>
                                                {e.damageGain > 0 ? "+" : ""}{e.damageGain}
                                            </td>
                                            <td className="text-end">{e.runningTotal > 0 ? "+" : ""}{e.runningTotal}</td>
                                        </tr>
                                    ))}
                                </tbody>
                              </Table>
                        }
                      </>
                }
            </Modal.Body>
            <Modal.Footer className="bg-dark border-secondary">
                <Button variant="secondary" onClick={onHide}>Close</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ConditionTrace;
