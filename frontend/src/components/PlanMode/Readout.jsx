import { Card, Table, Row, Col, Badge } from "react-bootstrap";

/*
    What a thousand fights came back as.

    Three rules run through all of it and none of them is taste.

    A mean is not a distribution, so the shape is shown beside the average and the average never
    travels alone. A frequency is a count: "prone landed in 431 of 1000 runs", never 43.1% of a prone,
    because half a condition is not a thing that happens. And damage taken is censored rather than
    merely spread, because it piles up at exactly the creature's own hit points once a dead creature
    stops taking any, so it is never printed without the number of runs that creature went down in.

    The premises sit on the face of it rather than behind a tooltip. Two runs are comparable only when
    those match, and saying so is the readout's job rather than the reader's memory's.
*/

const pct = (n, of) => (of > 0 ? `${n} of ${of}` : "-");

//A distribution as a row of bars, which is the only part of a shape a card has room for
function Histogram({ distribution }) {
    const buckets = distribution?.histogram ?? [];
    if (buckets.length === 0) return null;
    const tallest = Math.max(...buckets.map(b => b.count), 1);

    return (
        <div className="d-flex align-items-end gap-1 mt-2" style={{ height: "3.5rem" }}>
            {buckets.map((bucket, i) => (
                <div key={i} className="flex-fill d-flex flex-column justify-content-end align-items-center">
                    <div
                        title={`${bucket.from === bucket.to ? bucket.from : `${bucket.from} to ${bucket.to}`}: ${bucket.count}`}
                        style={{
                            width: "100%",
                            height: `${Math.round((bucket.count / tallest) * 100)}%`,
                            minHeight: bucket.count > 0 ? "2px" : 0,
                            background: "var(--bs-primary)",
                            opacity: 0.75,
                        }}
                    />
                    <span className="text-muted" style={{ fontSize: "0.65rem" }}>
                        {bucket.from === bucket.to ? bucket.from : ""}
                    </span>
                </div>
            ))}
        </div>
    );
}

function Distribution({ title, distribution, note }) {
    if (!distribution || distribution.n === 0) return null;
    const [lo, hi] = distribution.meanInterval ?? [];
    return (
        <Card className="h-100">
            <Card.Body>
                <div className="text-muted small">{title}</div>
                <div className="fs-4">{distribution.median}</div>
                <div className="small text-muted">
                    median. mean {distribution.mean} [{lo}, {hi}]
                </div>
                <div className="small text-muted">
                    {distribution.p10} to {distribution.p90} in eight runs out of ten, {distribution.min} to {distribution.max} across all of them
                </div>
                <Histogram distribution={distribution} />
                {note && <div className="small text-warning mt-1">{note}</div>}
            </Card.Body>
        </Card>
    );
}

function Premises({ premises }) {
    if (!premises) return null;
    const declared = Object.entries(premises.assumptions ?? {})
        .flatMap(([key, perSlot]) => Object.entries(perSlot ?? {}).map(([slotId, value]) => `${slotId} ${key} ${value}`));

    return (
        <Card className="mb-3">
            <Card.Header>The premises these numbers are of</Card.Header>
            <Card.Body className="small">
                <Row className="g-2">
                    <Col xs={6} md={3}><span className="text-muted">Runs</span><div>{premises.ran} of {premises.asked}</div></Col>
                    <Col xs={6} md={3}><span className="text-muted">Seed</span><div>{premises.seed}</div></Col>
                    <Col xs={6} md={3}><span className="text-muted">Round cap</span><div>{premises.roundCap}</div></Col>
                    <Col xs={6} md={3}><span className="text-muted">Out at</span><div>{premises.outRule === "dying" ? "dying" : "zero hit points"}</div></Col>
                    <Col xs={6} md={3}><span className="text-muted">Initiative</span><div>{premises.initiative}</div></Col>
                    <Col xs={6} md={3}><span className="text-muted">Took</span><div>{premises.elapsedMs} ms</div></Col>
                </Row>

                {premises.stoppedEarly && (
                    <div className="text-warning mt-2">
                        The batch ran out of time and handed back what finished. Runs are independent, so this is
                        a smaller sample rather than a wrong one.
                    </div>
                )}

                <div className="mt-2">
                    <span className="text-muted">Declared assumptions: </span>
                    {declared.length ? declared.join("; ") : "none, so the board did nothing either way"}
                </div>

                {(premises.pins ?? []).length > 0 && (
                    <div className="text-info mt-2">
                        Pinned: {premises.pins.map(p => `${p.slotId}/${p.lineId} to ${p.pinnedTo}`).join("; ")}.
                        A pin fixes everything the outcome pays for, not only the die, so these are conditional
                        numbers rather than the fight as it usually goes.
                    </div>
                )}

                <div className="text-muted mt-2">
                    Not modelled, and therefore free for a plan to exploit: {(premises.notModelled ?? []).join(", ")}.
                </div>

                {(premises.failures ?? []).length > 0 && (
                    <div className="text-danger mt-2">
                        {premises.failures.length} run{premises.failures.length === 1 ? "" : "s"} failed and are not in
                        these numbers: {premises.failures.slice(0, 3).map(f => f.message).join("; ")}
                    </div>
                )}
            </Card.Body>
        </Card>
    );
}

export default function Readout({ result }) {
    if (!result) return null;
    const { premises, outcomes, rounds, byActor, lines, conditions, assumptionsHeld } = result;
    const of = outcomes?.of ?? 0;

    return (
        <div>
            <Premises premises={premises} />

            <Row className="g-3 mb-3">
                <Col xs={12} md={6} lg={3}>
                    <Card className="h-100">
                        <Card.Body>
                            <div className="text-muted small">How it ended</div>
                            <div>Heroes won {pct(outcomes.heroesWin, of)}</div>
                            <div>Foes won {pct(outcomes.foesWin, of)}</div>
                            {outcomes.mutualDefeat > 0 && <div>Both sides down {pct(outcomes.mutualDefeat, of)}</div>}
                            {outcomes.unfinished > 0 && (
                                <div className="text-warning">
                                    Still going at the cap {pct(outcomes.unfinished, of)}
                                    <div className="small">left out of the rounds below, because a fight that was still
                                    going is not a fight that took {premises?.roundCap} rounds</div>
                                </div>
                            )}
                        </Card.Body>
                    </Card>
                </Col>
                <Col xs={12} md={6} lg={4}>
                    <Distribution title="Rounds, over the fights that finished" distribution={rounds} />
                </Col>
            </Row>

            <Card className="mb-3">
                <Card.Header>Each creature</Card.Header>
                <Table responsive size="sm" className="mb-0">
                    <thead>
                        <tr>
                            <th>Slot</th>
                            <th>Damage dealt</th>
                            <th>Uncapped</th>
                            <th>Damage taken</th>
                            <th>Went down in</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Object.values(byActor ?? {}).map(row => (
                            <tr key={row.slotId}>
                                <td>{row.label}</td>
                                <td>{row.damageDealt.median} <span className="text-muted small">med</span></td>
                                <td>{row.rawDamageDealt.median}</td>
                                <td>{row.damageTaken.median}</td>
                                <td className={row.downedIn > 0 ? "text-warning" : ""}>{pct(row.downedIn, of)}</td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
                <Card.Footer className="small text-muted">
                    Damage dealt is capped at what the target had left, which answers who did the killing; uncapped
                    answers how hard the build hits, and two builds that overkill by different amounts report the same
                    capped number. Damage taken is read beside the runs that creature went down in or not at all.
                </Card.Footer>
            </Card>

            <Card className="mb-3">
                <Card.Header>Every line, and what became of it</Card.Header>
                <Table responsive size="sm" className="mb-0">
                    <thead>
                        <tr>
                            <th>Slot</th>
                            <th>Line</th>
                            <th>Action</th>
                            <th>Fired</th>
                            <th>In runs</th>
                            <th>Illegal</th>
                            <th>Guard failed</th>
                            <th>Already spent</th>
                            <th>Unanswered</th>
                            <th>Landed</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(lines ?? []).map(row => {
                            const landed = (row.outcomes?.success ?? 0) + (row.outcomes?.criticalSuccess ?? 0);
                            const rolled = Object.values(row.outcomes ?? {}).reduce((a, b) => a + b, 0);
                            return (
                                <tr key={`${row.slotId}:${row.lineId}`} className={row.fired === 0 ? "text-muted" : ""}>
                                    <td>{row.slotId}</td>
                                    <td>{row.lineId}{row.pinnedTo && <Badge bg="info" text="dark" className="ms-1">{row.pinnedTo}</Badge>}</td>
                                    <td>{row.action?.name}</td>
                                    <td>{row.fired}</td>
                                    <td>{pct(row.firedIn, row.of)}</td>
                                    <td>{row.illegal || ""}</td>
                                    <td>{row.guardFailed || ""}</td>
                                    <td>{row.spent || ""}</td>
                                    <td className={row.unanswered ? "text-danger" : ""}>{row.unanswered || ""}</td>
                                    <td>{rolled > 0 ? `${landed} of ${rolled}` : ""}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </Table>
                <Card.Footer className="small text-muted">
                    Illegal, guard failed, already spent and unanswered count selection passes rather than turns: a
                    once-a-fight line is re-read and passed over on every action for the rest of the fight, so one that
                    fired in nearly every run still reports thousands of passes. A line that never fired keeps its row,
                    because a line missing from this table would be indistinguishable from one nobody wrote.
                </Card.Footer>
            </Card>

            {(conditions ?? []).length > 0 && (
                <Card className="mb-3">
                    <Card.Header>What landed</Card.Header>
                    <Table responsive size="sm" className="mb-0">
                        <thead>
                            <tr><th>Condition</th><th>From</th><th>On</th><th>Landed in</th><th>Applications</th></tr>
                        </thead>
                        <tbody>
                            {conditions.map(row => (
                                <tr key={`${row.slug}|${row.appliedByAction}|${row.on}`}>
                                    <td className="text-capitalize">{row.slug}</td>
                                    <td>{row.appliedByAction}</td>
                                    <td>{row.on}</td>
                                    <td>{pct(row.landedIn, row.of)}</td>
                                    <td>{row.landings}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                    <Card.Footer className="small text-muted">
                        Counted where they landed rather than read off the end of the fight. Frightened steps down at
                        the end of the frightened creature's turn, so a fight that ran two more rounds carries no trace
                        of one that landed in round one.
                    </Card.Footer>
                </Card>
            )}

            {Object.keys(assumptionsHeld ?? {}).length > 0 && (
                <Card className="mb-3">
                    <Card.Header>What the board actually did</Card.Header>
                    <Table responsive size="sm" className="mb-0">
                        <thead>
                            <tr><th>Creature</th><th>Flanking</th><th>Spent an action moving</th><th>In reach</th></tr>
                        </thead>
                        <tbody>
                            {Object.entries(assumptionsHeld).map(([actorId, rows]) => (
                                <tr key={actorId}>
                                    <td>{actorId}</td>
                                    <td>{pct(rows.flanking.held, rows.flanking.of)}</td>
                                    <td>{pct(rows.spendsMoving.held, rows.spendsMoving.of)}</td>
                                    <td>{pct(rows.inReach.held, rows.inReach.of)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                    <Card.Footer className="small text-muted">
                        Declared against drawn. A flanking chance of half that came out at half is a check nobody
                        needed; one that came out at a fifth because the creature kept dying in round two is the sort
                        of thing that halves an answer without saying so.
                    </Card.Footer>
                </Card>
            )}
        </div>
    );
}
