import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, Button, Form, Row, Col, Spinner, Badge } from "react-bootstrap";
import LineRow from "./LineRow";
import { fetchPlanOptions, draftFromFight } from "./planModeApi";
import { ASSUMPTIONS } from "./planVocabulary";
import { usePlanModeStore, LIMITS } from "../../store/planModeStore";
import { usePlanRecorderStore } from "../../store/planRecorderStore";
import { planProblems } from "../../../../backend/modules/encounter/plan/select.js";

/*
    One creature in the fight: who stands in the slot, what the board is assumed to do for them, and
    the list they act on.

    The slot rather than the character is the thing addressed, and that is load bearing rather than
    tidy. The questions people ask are about a matchup, and a comparison is the same scenario with a
    different occupant in one slot and everything else held still: same foes, same seed, same
    assumptions. Two creatures cannot be lined up that way if the run keys everything by who they are.
*/

//What the run will refuse, worked out here so an author is not told after twelve lines and a wait
const problemsFor = (plan) => planProblems(plan ?? { lines: [] }, { advisories: true });

const forLine = (problems, lineId) => problems
    .filter(p => p.startsWith(`${lineId}: `))
    .map(p => p.slice(lineId.length + 2));

export default function SlotCard({ slot, side, characters, conditions, slots }) {
    const { updateSlot, removeSlot, addLine, updateLine, removeLine, moveLine, setPlan, setAssumption } =
        usePlanModeStore();
    const assumptions = usePlanModeStore(state => state.scenario.assumptions);
    const takes = usePlanRecorderStore(state => state.takes);

    const [options, setOptions] = useState({ actions: [], loading: false, error: "" });
    const [draft, setDraft] = useState({ busy: false, notes: [], error: "", of: 0 });
    const [showAssumptions, setShowAssumptions] = useState(false);

    const characterId = slot.characterId;

    useEffect(() => {
        if (!characterId) { setOptions({ actions: [], loading: false, error: "" }); return; }
        let live = true;
        setOptions(o => ({ ...o, loading: true, error: "" }));
        /*
            Asked for the state a line would fire in rather than for a creature mid-fight: full health,
            three actions, no MAP and nothing spent. A line is authored for the general case, and the
            things that gate one turn to turn are what the clauses are for.
        */
        fetchPlanOptions(characterId, { critSpec: slot.critSpec })
            .then(data => { if (live) setOptions({ actions: data.actions ?? [], loading: false, error: "" }); })
            .catch(err => { if (live) setOptions({ actions: [], loading: false, error: err.message }); });
        return () => { live = false; };
    }, [characterId, slot.critSpec]);

    const lines = slot.plan?.lines ?? [];
    const problems = useMemo(() => problemsFor(slot.plan), [slot.plan]);

    //The recording holds the whole fight; this slot's share of it is what can be drafted from
    const mine = useMemo(
        () => takes.filter(t => t.actorSourceID === characterId).length,
        [takes, characterId],
    );

    const onDraft = useCallback(async () => {
        setDraft({ busy: true, notes: [], error: "", of: 0 });
        try {
            const result = await draftFromFight(characterId, takes);
            setPlan(slot.id, result.plan);
            setDraft({ busy: false, notes: result.notes ?? [], error: "", of: result.of ?? 0 });
        } catch (err) {
            setDraft({ busy: false, notes: [], error: err.message, of: 0 });
        }
    }, [characterId, takes, setPlan, slot.id]);

    const legalFirst = useMemo(
        () => [...options.actions].sort((a, b) => Number(b.legal) - Number(a.legal)),
        [options.actions],
    );

    return (
        <Card className="mb-3">
            <Card.Header className="d-flex align-items-center gap-2 flex-wrap">
                <Badge bg={side === "foe" ? "danger" : "primary"}>{side === "foe" ? "Foe" : "Hero"}</Badge>
                <code className="text-muted">{slot.id}</code>

                <Form.Control
                    size="sm"
                    style={{ maxWidth: "12rem" }}
                    placeholder="what this slot is for"
                    aria-label="Slot label"
                    value={slot.label ?? ""}
                    onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                />

                <Form.Select
                    size="sm"
                    style={{ maxWidth: "16rem" }}
                    aria-label="Character in this slot"
                    value={slot.characterId ?? ""}
                    onChange={(e) => updateSlot(slot.id, { characterId: e.target.value || null })}
                >
                    <option value="">nobody yet</option>
                    {characters.map(c => (
                        <option key={c._id} value={c._id}>{c.characterName}</option>
                    ))}
                </Form.Select>

                <Form.Check
                    type="switch"
                    id={`critspec-${slot.id}`}
                    label="Crit spec"
                    checked={slot.critSpec === true}
                    onChange={(e) => updateSlot(slot.id, { critSpec: e.target.checked })}
                />

                <Button
                    size="sm" variant="outline-secondary" className="ms-auto"
                    onClick={() => setShowAssumptions(s => !s)}
                >
                    Assumptions
                </Button>
                <Button size="sm" variant="outline-danger" onClick={() => removeSlot(slot.id)}>
                    Remove slot
                </Button>
            </Card.Header>

            <Card.Body>
                {showAssumptions && (
                    <div className="mb-3 pb-2 border-bottom">
                        <div className="text-muted small mb-2">
                            The board this fight does not have. Nothing here is a position: it is how often
                            the position would have been favourable, declared once and drawn per turn, and
                            printed with every result so nobody has to remember what was set up an hour ago.
                        </div>
                        <Row className="g-2">
                            {ASSUMPTIONS.map(a => {
                                const value = assumptions?.[a.id]?.[slot.id];
                                return (
                                    <Col xs={12} md={6} lg={4} key={a.id}>
                                        <Form.Label className="small mb-0">{a.label}</Form.Label>
                                        <Form.Control
                                            size="sm"
                                            type="number"
                                            step={a.kind === "chance" ? 0.05 : 1}
                                            min={a.kind === "increment" ? 1 : 0}
                                            max={a.kind === "chance" ? 1 : undefined}
                                            placeholder="not declared"
                                            value={value ?? ""}
                                            onChange={(e) => setAssumption(
                                                slot.id, a.id, e.target.value === "" ? null : Number(e.target.value),
                                            )}
                                        />
                                        <div className="text-muted" style={{ fontSize: "0.75rem" }}>{a.about}</div>
                                    </Col>
                                );
                            })}
                        </Row>
                    </div>
                )}

                {!characterId && (
                    <div className="text-muted">Put someone in this slot and their actions will load.</div>
                )}

                {options.loading && <Spinner animation="border" size="sm" />}
                {options.error && <div className="text-warning small">{options.error}</div>}

                {characterId && !options.loading && (
                    <>
                        <div className="d-flex gap-2 align-items-center flex-wrap mb-2">
                            <Button
                                size="sm"
                                onClick={() => {
                                    const first = legalFirst.find(a => a.legal) ?? legalFirst[0];
                                    if (first) addLine(slot.id, { name: first.name, type: first.type });
                                }}
                                disabled={lines.length >= LIMITS.lines || legalFirst.length === 0}
                            >
                                Add a line
                            </Button>

                            <Button
                                size="sm" variant="outline-primary"
                                disabled={draft.busy || mine === 0}
                                onClick={onDraft}
                                title={mine === 0
                                    ? "Nothing in the recorded fight was taken by this character"
                                    : `Draft a list from the ${mine} actions this character took`}
                            >
                                {draft.busy ? "Drafting..." : `Draft from the fight (${mine})`}
                            </Button>

                            <span className="text-muted small">
                                {lines.length} of {LIMITS.lines} lines
                            </span>
                        </div>

                        {draft.error && <div className="text-warning small mb-2">{draft.error}</div>}
                        {draft.of > 0 && (
                            <div className="small mb-2">
                                <div className="text-success">
                                    Drafted from {draft.of} recorded action{draft.of === 1 ? "" : "s"}. This is a draft,
                                    not a recording: what survived is the set of things done and the reasons behind them,
                                    never the order they sat in.
                                </div>
                                {draft.notes.map((n, i) => (
                                    <div className="text-muted" key={i}>
                                        {n.lineId ? `${n.lineId}: ` : ""}{n.note}
                                    </div>
                                ))}
                            </div>
                        )}

                        {lines.length === 0 && (
                            <div className="text-muted">
                                An empty list does nothing at all. Draft one from a fight you have played, or add
                                the line this creature does most and work down from it.
                            </div>
                        )}

                        {lines.map((line, index) => (
                            <LineRow
                                key={line.id}
                                line={line}
                                index={index}
                                count={lines.length}
                                actions={legalFirst}
                                slots={slots}
                                conditions={conditions}
                                problems={forLine(problems, line.id)}
                                onChange={(lineId, patch) => updateLine(slot.id, lineId, patch)}
                                onRemove={(lineId) => removeLine(slot.id, lineId)}
                                onMove={(from, to) => moveLine(slot.id, from, to)}
                            />
                        ))}

                        {problems.filter(p => !lines.some(l => p.startsWith(`${l.id}: `))).map(p => (
                            <div className="text-warning small" key={p}>{p}</div>
                        ))}
                    </>
                )}
            </Card.Body>
        </Card>
    );
}
