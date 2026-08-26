import { Card, Table, Badge } from "react-bootstrap";

/*
    The plan, run against the fight it was drafted from, step by step.

    What this is for: everything the drafter decides is a claim about why an action happened, and a
    claim like that cannot be checked against the recording it came out of. Replaying it can. Anything
    the draft forgot shows up as a step where the plan did something the player did not.

    What it is not for: proving the plan is good. A recording is a sequence and a plan is a priority
    list, so a plan that replays perfectly describes one fight faithfully and says nothing at all about
    the other nine hundred and ninety nine.
*/

const KIND_LABELS = {
    actor: "a different creature acted",
    action: "a different action",
    answers: "the same action, answered differently",
    targets: "the same action, a different target",
    missing: "the plan ran out",
    extra: "the plan kept going",
};

const answersLine = (answers) => {
    const entries = Object.entries(answers ?? {});
    return entries.length ? entries.map(([k, v]) => `${k}: ${v}`).join(", ") : "-";
};

const stepCell = (step) => {
    if (!step) return <span className="text-muted">nothing</span>;
    return (
        <>
            <div>{step.action?.name}</div>
            <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                {step.slotId} to {(step.targetSlotIds ?? []).join(", ") || "itself"} · {answersLine(step.answers)}
            </div>
        </>
    );
};

export default function ReplayDiff({ result }) {
    if (!result) return null;

    if (!result.ran) {
        return (
            <Card className="mb-3 border-warning">
                <Card.Header>The recording cannot be lined up with this scenario</Card.Header>
                <Card.Body className="small">
                    {(result.problems ?? []).map(p => <div key={p}>{p}</div>)}
                </Card.Body>
            </Card>
        );
    }

    const verdict = result.decisionsMatched
        ? (result.complete
            ? "The plan did what the fight did, every step of it."
            : "Every step the two fights share is the same decision. They part only at the end, which is the drift below rather than the plan.")
        : `The plan and the fight part at step ${result.decisionDivergedAt + 1}.`;

    return (
        <Card className="mb-3">
            <Card.Header className="d-flex align-items-center gap-2 flex-wrap">
                <span>Replayed against the fight it came from</span>
                <Badge bg={result.decisionsMatched ? "success" : "warning"} text={result.decisionsMatched ? undefined : "dark"}>
                    {result.matched} of {Math.max(result.of, result.took)} steps matched
                </Badge>
                <span className="text-muted small ms-auto">
                    the replayed fight ran {result.run?.rounds} rounds and ended {result.run?.outcome}
                </span>
            </Card.Header>

            <Card.Body className="pb-0">
                <div className={result.decisionsMatched ? "text-success" : "text-warning"}>{verdict}</div>

                {(result.caveats ?? []).length > 0 && (
                    <ul className="text-muted small mt-2 mb-2">
                        {result.caveats.map(c => <li key={c}>{c}</li>)}
                    </ul>
                )}

                {(result.notes ?? []).length > 0 && (
                    <div className="small mb-2">
                        <div className="text-muted">What the drafter declined to decide for you:</div>
                        {result.notes.map((n, i) => (
                            <div className="text-muted" key={i}>
                                {n.slotId}{n.lineId ? `/${n.lineId}` : ""}: {n.note}
                            </div>
                        ))}
                    </div>
                )}
            </Card.Body>

            <Table responsive size="sm" className="mb-0">
                <thead>
                    <tr>
                        <th style={{ width: "3rem" }}>#</th>
                        <th>The fight</th>
                        <th>The plan</th>
                        <th>Pinned to</th>
                        <th>Difference</th>
                    </tr>
                </thead>
                <tbody>
                    {(result.steps ?? []).map(step => (
                        <tr
                            key={step.index}
                            className={step.matched ? "" : "table-warning"}
                        >
                            <td>{step.index + 1}</td>
                            <td>{stepCell(step.recorded)}</td>
                            <td>{stepCell(step.replayed)}</td>
                            <td className="small">
                                {step.replayed?.pinnedTo
                                    ? Object.values(step.replayed.pinnedTo).join(", ")
                                    : <span className="text-muted">rolled</span>}
                            </td>
                            <td className="small">
                                {step.matched
                                    ? ""
                                    : <><strong>{KIND_LABELS[step.kind] ?? step.kind}</strong><div>{step.why}</div></>}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </Table>

            <Card.Footer className="small text-muted">
                The first divergence is the finding. Everything after it is two fights that have already parted, so a
                diff with one real problem in it can report twenty rows and mean one.
            </Card.Footer>
        </Card>
    );
}
