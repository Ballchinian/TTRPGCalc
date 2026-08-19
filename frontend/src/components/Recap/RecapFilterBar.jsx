import { Form, Button, Row, Col } from "react-bootstrap";
import { NO_FILTER, isFiltering } from "./recapFilter";

const labelStyle = { fontSize: "0.75em" };

function Select({ label, value, onChange, options, allLabel }) {
    return (
        <Form.Group>
            <Form.Label className="text-muted mb-1" style={labelStyle}>{label}</Form.Label>
            <Form.Select size="sm" data-bs-theme="dark" value={value} onChange={e => onChange(e.target.value)}>
                <option value="">{allLabel}</option>
                {options.map(o => (
                    typeof o === "string"
                        ? <option key={o} value={o}>{o}</option>
                        : <option key={o.value} value={o.value}>{o.label}</option>
                ))}
            </Form.Select>
        </Form.Group>
    );
}

/*
    The recap's query row. Filters are deliberately not persisted with the toggles: a toggle is how
    someone reads a recap, a filter is a question asked once, and coming back to a recap silently
    showing one actor's rows would read as a recap that had lost the rest of the fight.
*/
function RecapFilterBar({ filter, onChange, options, shown, total }) {
    const set = (key, value) => onChange({ ...filter, [key]: value });
    const filtering = isFiltering(filter);

    return (
        <div className="border border-secondary rounded p-2 mb-3">
            <Row className="g-2 align-items-end">
                <Col xs={6} md={2}>
                    <Select label="Actor" value={filter.actor} onChange={v => set("actor", v)} options={options.actors} allLabel="Everyone" />
                </Col>
                <Col xs={6} md={2}>
                    <Select label="Target" value={filter.target} onChange={v => set("target", v)} options={options.targets} allLabel="Any target" />
                </Col>
                <Col xs={6} md={2}>
                    <Select label="Action" value={filter.action} onChange={v => set("action", v)} options={options.actions} allLabel="Any action" />
                </Col>
                <Col xs={6} md={2}>
                    <Select label="Condition" value={filter.condition} onChange={v => set("condition", v)} options={options.conditions} allLabel="Any condition" />
                </Col>
                <Col xs={8} md={3}>
                    <Form.Label className="text-muted mb-1" style={labelStyle}>Rounds</Form.Label>
                    <div className="d-flex align-items-center gap-1">
                        <Form.Control
                            size="sm"
                            type="number"
                            data-bs-theme="dark"
                            placeholder={options.firstRound ?? "from"}
                            value={filter.roundFrom}
                            onChange={e => set("roundFrom", e.target.value)}
                        />
                        <span className="text-muted">to</span>
                        <Form.Control
                            size="sm"
                            type="number"
                            data-bs-theme="dark"
                            placeholder={options.lastRound ?? "to"}
                            value={filter.roundTo}
                            onChange={e => set("roundTo", e.target.value)}
                        />
                    </div>
                </Col>
                <Col xs={4} md={1}>
                    <Button size="sm" variant="outline-secondary" className="w-100" disabled={!filtering} onClick={() => onChange({ ...NO_FILTER })}>
                        Clear
                    </Button>
                </Col>
            </Row>

            {filtering && (
                <div className="text-muted mt-2" style={{ fontSize: "0.8em" }}>
                    Showing {shown} of {total} actions. Every total below is for the filtered rows only.
                </div>
            )}
        </div>
    );
}

export default RecapFilterBar;
