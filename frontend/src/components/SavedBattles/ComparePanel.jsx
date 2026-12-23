import { useState } from "react";
import { Button, Card, Col, Form, Row } from "react-bootstrap";
import { METRIC_VIEWS } from "./battleComparison";
import ComparisonGrid from "./ComparisonGrid";
import ComparisonWarnings from "./ComparisonWarnings";
import { comparisonToCSV, comparisonToJSON, downloadFile } from "./exportComparison";

function ComparePanel({ selectedIds, comparison }) {
    const { battles, baselineId, setBaselineId, comparing, compare, warnings, columns, lengthsDiffer } = comparison;
    const [view, setView] = useState("total");
    return (
        <Card>
            <Card.Body>
                <h5 className="mb-3">Compare battles</h5>
                <Row className="g-2 align-items-center">
                    <Col>
                        <span className="text-muted small">
                            {selectedIds.length === 0
                                ? "Tick two or more battles above to compare them."
                                : `${selectedIds.length} selected. Every column is read against the baseline.`}
                        </span>
                    </Col>
                    <Col xs="auto">
                        <Button variant="success" onClick={() => compare(selectedIds)} disabled={comparing || selectedIds.length < 2}>
                            {comparing ? "Comparing..." : "Compare"}
                        </Button>
                    </Col>
                </Row>

                {battles && (
                    <>
                        <Row className="g-2 align-items-end mt-2">
                            <Col xs={12} md={6}>
                                <Form.Label className="small text-muted mb-1">Baseline</Form.Label>
                                <Form.Select value={baselineId} onChange={e => setBaselineId(e.target.value)}>
                                    {battles.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                                </Form.Select>
                            </Col>
                            <Col xs={12} md={6}>
                                <Form.Label className="small text-muted mb-1">Read figures as</Form.Label>
                                <Form.Select value={view} onChange={e => setView(e.target.value)}>
                                    {METRIC_VIEWS.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
                                </Form.Select>
                            </Col>
                            <Col xs={12}>
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    className="me-2"
                                    onClick={() => downloadFile("battle-comparison.csv", "text/csv", comparisonToCSV(columns, view))}
                                >
                                    Export CSV
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline-secondary"
                                    onClick={() => downloadFile("battle-comparison.json", "application/json", comparisonToJSON(columns, view))}
                                >
                                    Export JSON
                                </Button>
                            </Col>
                        </Row>
                        <ComparisonWarnings warnings={warnings} lengthsDiffer={lengthsDiffer && view === "total"} />
                        <ComparisonGrid columns={columns} baseline={warnings.baseline} view={view} />
                    </>
                )}
            </Card.Body>
        </Card>
    );
}

export default ComparePanel;
