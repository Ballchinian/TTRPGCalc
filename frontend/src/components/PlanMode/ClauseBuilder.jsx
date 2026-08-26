import { Button, Form, Row, Col } from "react-bootstrap";
import {
    CLAUSE_SUBJECTS, SUBJECT_LABELS, CLAUSE_FIELDS, testsFor, labelForTest,
} from "./planVocabulary";

/*
    The guard on a line: every clause is a comparison against state the engine already holds.

    All the clauses on a row are ANDed and there is no OR anywhere, because if you want OR you write
    two lines and let the priority order decide between them. That is the discipline of the list rather
    than a limitation of it, and it is what keeps a plan readable back: a summary whose premises nobody
    can state is the failure mode the whole readout exists to avoid.
*/

const defaultClause = () => ({ subject: "self", test: "hasCondition", arg: "", value: 1 });

//A test that changed subject may not exist for the new one, so the row moves to something that does
const testForSubject = (subject, test) => (testsFor(subject).includes(test) ? test : testsFor(subject)[0]);

export default function ClauseBuilder({ clauses = [], conditions = [], onChange }) {
    const set = (index, patch) => onChange(clauses.map((c, i) => (i === index ? { ...c, ...patch } : c)));
    const remove = (index) => onChange(clauses.filter((_, i) => i !== index));

    return (
        <div>
            {clauses.length === 0 && (
                <div className="text-muted small mb-2">
                    No condition: this line fires whenever it is legal and nothing above it did.
                </div>
            )}

            {clauses.map((clause, index) => {
                const fields = CLAUSE_FIELDS[clause.test] ?? {};
                return (
                    <Row key={index} className="g-1 mb-1 align-items-center">
                        <Col xs="auto" className="text-muted small">{index === 0 ? "when" : "and"}</Col>

                        <Col xs={12} sm={3}>
                            <Form.Select
                                size="sm"
                                aria-label="Clause subject"
                                value={clause.subject ?? "self"}
                                onChange={(e) => {
                                    const subject = e.target.value;
                                    set(index, { subject, test: testForSubject(subject, clause.test) });
                                }}
                            >
                                {CLAUSE_SUBJECTS.map(s => (
                                    <option key={s} value={s}>{SUBJECT_LABELS[s] ?? s}</option>
                                ))}
                            </Form.Select>
                        </Col>

                        <Col xs={12} sm={4}>
                            <Form.Select
                                size="sm"
                                aria-label="Clause test"
                                value={clause.test ?? ""}
                                onChange={(e) => set(index, { test: e.target.value })}
                            >
                                {testsFor(clause.subject ?? "self").map(id => (
                                    <option key={id} value={id}>{labelForTest(id)}</option>
                                ))}
                            </Form.Select>
                        </Col>

                        {fields.arg === "condition" && (
                            <Col xs={7} sm={2}>
                                <Form.Control
                                    size="sm"
                                    list="plan-conditions"
                                    aria-label="Condition"
                                    placeholder="condition"
                                    value={clause.arg ?? ""}
                                    onChange={(e) => set(index, { arg: e.target.value.trim().toLowerCase() })}
                                />
                            </Col>
                        )}

                        {fields.arg === "pool" && (
                            <Col xs={7} sm={2}>
                                <Form.Select
                                    size="sm"
                                    aria-label="Resource pool"
                                    value={clause.arg ?? "focus"}
                                    onChange={(e) => {
                                        const raw = e.target.value;
                                        //A slot rank is a number to the engine; focus is the string
                                        set(index, { arg: raw === "focus" ? "focus" : Number(raw) });
                                    }}
                                >
                                    <option value="focus">focus points</option>
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(rank => (
                                        <option key={rank} value={rank}>rank {rank} slots</option>
                                    ))}
                                </Form.Select>
                            </Col>
                        )}

                        {fields.value && (
                            <Col xs={5} sm={2}>
                                <Form.Control
                                    size="sm"
                                    type="number"
                                    aria-label="Clause value"
                                    step={fields.value === "fraction" ? 0.05 : 1}
                                    min={0}
                                    max={fields.value === "fraction" ? 1 : undefined}
                                    value={clause.value ?? ""}
                                    onChange={(e) => set(index, { value: e.target.value === "" ? "" : Number(e.target.value) })}
                                />
                            </Col>
                        )}

                        <Col xs="auto" className="ms-auto">
                            <Button size="sm" variant="outline-secondary" onClick={() => remove(index)}>
                                Remove
                            </Button>
                        </Col>
                    </Row>
                );
            })}

            <datalist id="plan-conditions">
                {conditions.map(name => <option key={name} value={name} />)}
            </datalist>

            <Button size="sm" variant="outline-secondary" onClick={() => onChange([...clauses, defaultClause()])}>
                Add a condition
            </Button>
        </div>
    );
}
