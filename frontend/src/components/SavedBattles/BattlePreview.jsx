import { Col, Row, Spinner } from "react-bootstrap";

//A party as a readable line, trimmed so a six-strong side does not wrap the list open
const namesLine = (names) => {
    if (names.length === 0) return "nobody";
    if (names.length <= 4) return names.join(", ");
    return `${names.slice(0, 4).join(", ")} and ${names.length - 4} more`;
};

//state is one battle's { loading, error, data }, or undefined before the first fetch
function BattlePreview({ state }) {
    if (!state || state.loading) return <Spinner animation="border" size="sm" />;
    if (state.error) return <span className="text-warning small">{state.error}</span>;

    const p = state.data;
    return (
        <div className="small">
            <Row className="g-2">
                <Col xs={6} md={3}><span className="text-muted">Rounds</span><div>{p.rounds}</div></Col>
                <Col xs={6} md={3}><span className="text-muted">Actions</span><div>{p.actions}</div></Col>
                <Col xs={6} md={3}><span className="text-muted">Total damage</span><div>{p.totalDamage}</div></Col>
                <Col xs={6} md={3}><span className="text-muted">Resolved as</span><div>{p.diceModes}</div></Col>
                <Col xs={12} md={6}><span className="text-muted">Heroes</span><div>{namesLine(p.heroes)}</div></Col>
                <Col xs={12} md={6}><span className="text-muted">Foes</span><div>{namesLine(p.foes)}</div></Col>
                <Col xs={12}>
                    <span className="text-muted">Biggest condition</span>
                    <div>
                        {p.topCondition
                            ? <span className="text-capitalize">{p.topCondition.name} ({p.topCondition.damage} damage)</span>
                            : "no condition moved any damage"}
                    </div>
                </Col>
            </Row>
            {p.notes.length > 0 && (
                <div className="text-warning mt-2">{p.notes.map(n => <div key={n}>{n}</div>)}</div>
            )}
        </div>
    );
}

export default BattlePreview;
