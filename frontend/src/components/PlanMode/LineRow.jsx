import { useState } from "react";
import { Button, Card, Form, Row, Col, Badge } from "react-bootstrap";
import ClauseBuilder from "./ClauseBuilder";
import {
    TARGETING_RULES, labelForTargeting, DEGREES, ONCE_OPTIONS, ON_ILLEGAL_OPTIONS,
} from "./planVocabulary";

/*
    One line of the priority list.

    The list is read top to bottom every time the creature has an action to spend, and the first line
    whose action is legal and whose guard holds is the one that fires. So the row's position is the
    most meaningful thing on it, which is why the reorder controls sit at the front rather than behind
    a menu.

    Every option in every control comes from POST /api/plans/options for this character, which is the
    same legality.js the loop fires against. An action the character cannot take is shown anyway,
    unpickable, with the reason on it: that is the pattern the spent flourish already set in the
    simulator, and "why can I not pick the Finisher" is the question the panache economy turns on.
*/

const keyOf = (action) => `${action?.type}:${action?.name}`;

//What the line answers, in the order the registry asks: what the Strike is, then what with, then where from
function Answers({ questions, answers, onChange }) {
    const asked = questions.filter(q => !q.derived);
    if (asked.length === 0) return null;

    return (
        <Row className="g-2 mt-1">
            {asked.map(question => {
                const given = answers?.[question.id];
                return (
                    <Col xs={12} sm={6} md={4} key={question.id}>
                        <Form.Label className="small text-muted mb-0">{question.label}</Form.Label>
                        <Form.Select
                            size="sm"
                            value={given === undefined ? "" : String(given)}
                            //Unanswered is refused by the run and named, never defaulted, so the empty
                            //option is a real choice the author has to make rather than a placeholder
                            isInvalid={given === undefined}
                            onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === "") return onChange(question.id, undefined);
                                const match = question.options.find(o => String(o.id) === raw);
                                onChange(question.id, match ? match.id : raw);
                            }}
                        >
                            <option value="">not answered</option>
                            {question.options.map(option => (
                                <option key={String(option.id)} value={String(option.id)} disabled={option.disabled}>
                                    {option.label}{option.disabled && option.reason ? ` - ${option.reason}` : ""}
                                </option>
                            ))}
                        </Form.Select>
                    </Col>
                );
            })}
        </Row>
    );
}

export default function LineRow({
    line, index, count, actions, slots, conditions, problems = [],
    onChange, onRemove, onMove,
}) {
    const [open, setOpen] = useState(false);

    const action = actions.find(a => keyOf(a) === keyOf(line.action)) ?? null;
    const targeting = line.targeting;
    const rule = typeof targeting === "string" ? targeting : targeting?.rule ?? "";

    const set = (patch) => onChange(line.id, patch);

    return (
        <Card className={`mb-2 ${problems.length ? "border-warning" : ""}`}>
            <Card.Body className="py-2">
                <Row className="g-2 align-items-center">
                    <Col xs="auto">
                        <div className="d-flex flex-column">
                            <Button
                                size="sm" variant="link" className="p-0 lh-1"
                                aria-label="Move line up"
                                disabled={index === 0}
                                onClick={() => onMove(index, index - 1)}
                            >▲</Button>
                            <span className="text-muted small text-center">{index + 1}</span>
                            <Button
                                size="sm" variant="link" className="p-0 lh-1"
                                aria-label="Move line down"
                                disabled={index === count - 1}
                                onClick={() => onMove(index, index + 1)}
                            >▼</Button>
                        </div>
                    </Col>

                    <Col xs={12} sm={4}>
                        <Form.Select
                            size="sm"
                            aria-label="Action"
                            value={keyOf(line.action)}
                            onChange={(e) => {
                                const picked = actions.find(a => keyOf(a) === e.target.value);
                                //A new action asks different questions, so the old answers do not carry
                                if (picked) set({ action: { name: picked.name, type: picked.type }, answers: {} });
                            }}
                        >
                            {!action && <option value={keyOf(line.action)}>{line.action?.name} (not on the shelf)</option>}
                            {actions.map(a => (
                                <option key={keyOf(a)} value={keyOf(a)} disabled={!a.legal}>
                                    {a.name}{a.legal ? "" : ` - ${a.reason}`}
                                </option>
                            ))}
                        </Form.Select>
                    </Col>

                    <Col xs={12} sm={4}>
                        <Form.Select
                            size="sm"
                            aria-label="Targeting"
                            value={rule}
                            onChange={(e) => {
                                const next = e.target.value;
                                set({ targeting: next === "namedSlot" ? { rule: "namedSlot", slotId: slots[0]?.id ?? "" } : next });
                            }}
                        >
                            <option value="">the enemy with the fewest hit points (default)</option>
                            {TARGETING_RULES.map(r => (
                                <option key={r} value={r}>{labelForTargeting(r)}</option>
                            ))}
                        </Form.Select>
                    </Col>

                    {rule === "namedSlot" && (
                        <Col xs={12} sm={3}>
                            <Form.Select
                                size="sm"
                                aria-label="Named slot"
                                value={targeting?.slotId ?? ""}
                                onChange={(e) => set({ targeting: { rule: "namedSlot", slotId: e.target.value } })}
                            >
                                {slots.map(s => <option key={s.id} value={s.id}>{s.label || s.id}</option>)}
                            </Form.Select>
                        </Col>
                    )}

                    <Col xs="auto" className="ms-auto d-flex gap-1">
                        {line.once && <Badge bg="secondary">{line.once === "perTurn" ? "once a turn" : "once a fight"}</Badge>}
                        {line.pin && <Badge bg="info" text="dark">pinned</Badge>}
                        {(line.when ?? []).length > 0 && <Badge bg="light" text="dark">{line.when.length} condition{line.when.length > 1 ? "s" : ""}</Badge>}
                        <Button size="sm" variant="outline-secondary" onClick={() => setOpen(o => !o)}>
                            {open ? "Less" : "More"}
                        </Button>
                        <Button size="sm" variant="outline-danger" onClick={() => onRemove(line.id)}>Remove</Button>
                    </Col>
                </Row>

                {action && <Answers
                    questions={action.questions ?? []}
                    answers={line.answers}
                    onChange={(id, value) => set({
                        answers: value === undefined
                            ? Object.fromEntries(Object.entries(line.answers ?? {}).filter(([k]) => k !== id))
                            : { ...(line.answers ?? {}), [id]: value },
                    })}
                />}

                {problems.length > 0 && (
                    <div className="text-warning small mt-2">
                        {problems.map(p => <div key={p}>{p}</div>)}
                    </div>
                )}

                {open && (
                    <div className="mt-3 pt-2 border-top">
                        <ClauseBuilder
                            clauses={line.when ?? []}
                            conditions={conditions}
                            onChange={(when) => set({ when })}
                        />

                        <Row className="g-2 mt-2">
                            <Col xs={12} md={4}>
                                <Form.Label className="small text-muted mb-0">Taken</Form.Label>
                                <Form.Select
                                    size="sm"
                                    value={line.once ?? ""}
                                    onChange={(e) => set({ once: e.target.value || null })}
                                >
                                    {ONCE_OPTIONS.map(o => <option key={String(o.id)} value={o.id ?? ""}>{o.label}</option>)}
                                </Form.Select>
                            </Col>

                            <Col xs={12} md={4}>
                                <Form.Label className="small text-muted mb-0">Dice</Form.Label>
                                <Form.Select
                                    size="sm"
                                    value={line.pin ?? ""}
                                    onChange={(e) => set({ pin: e.target.value || null })}
                                >
                                    <option value="">rolled</option>
                                    {DEGREES.map(d => <option key={d.id} value={d.id}>pinned to {d.label.toLowerCase()}</option>)}
                                </Form.Select>
                            </Col>

                            <Col xs={12} md={4}>
                                <Form.Label className="small text-muted mb-0">If it cannot be taken</Form.Label>
                                <Form.Select
                                    size="sm"
                                    value={line.onIllegal ?? "skip"}
                                    onChange={(e) => set({ onIllegal: e.target.value })}
                                >
                                    {ON_ILLEGAL_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                                </Form.Select>
                            </Col>
                        </Row>

                        {line.pin && (
                            <div className="text-info small mt-2">
                                A pinned line is a premise, not a roll: every run of this plan resolves it that way, and
                                everything the outcome pays for is pinned with it. Two pins can describe a fight that
                                happens in four games out of a hundred.
                            </div>
                        )}
                    </div>
                )}
            </Card.Body>
        </Card>
    );
}
