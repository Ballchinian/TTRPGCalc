import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Card, Button, Form, Table, Spinner, Row, Col, Modal } from "react-bootstrap";
import { listSavedBattles, getSavedBattle, deleteSavedBattle, MAX_SAVED_BATTLES } from "./savedBattlesApi";
import {
    restoreBattle, summarizeRecap, migrateSnapshot,
    comparisonWarnings, actorRows, COMPARABILITY_SETTINGS, DICE_MODE_LABELS,
} from "./battleSnapshot";
import { useBattleStore } from "../../store/battleStore";

const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "");

//The headline metrics shown for each battle in the compare view
const METRICS = [
    { key: "rounds", label: "Rounds" },
    { key: "actions", label: "Actions taken" },
    { key: "totalDamage", label: "Total damage (both sides)" },
    { key: "heroDamage", label: "Hero party damage" },
    { key: "foeDamage", label: "Foe party damage" },
    { key: "conditionDamage", label: "Damage added by conditions" },
    { key: "offGuardDamage", label: "Off-guard contribution" },
    { key: "critSpecDamage", label: "Crit-spec damage" },
    { key: "kills", label: "Kills" },
];

//Damage that never landed, split by what stopped it. Separate from METRICS because these measure the
//opposite side of the fight: what was removed rather than what was dealt.
const PREVENTED_METRICS = [
    { key: "damagePrevented", label: "Damage prevented (total)" },
    { key: "preventedByResistance", label: "...by resistance" },
    { key: "preventedByImmunity", label: "...by immunity" },
    { key: "preventedByTempHP", label: "...by temporary HP" },
    { key: "preventedByDebuffs", label: "...by debuffs on the attacker" },
    { key: "addedByWeakness", label: "Extra damage from weakness" },
];

const GAIN = "#5fbf6b";
const LOSS = "var(--app-danger)";

function SavedBattles() {
    const navigate = useNavigate();
    const [battles, setBattles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    //The battle the delete confirmation is asking about; null when the dialog is closed
    const [pendingDelete, setPendingDelete] = useState(null);

    //Detach the loaded-battle tag if the slot it points at gets deleted, so a later Save won't try to
    //overwrite a battle that no longer exists.
    const loadedBattle = useBattleStore(state => state.loadedBattle);
    const setLoadedBattle = useBattleStore(state => state.setLoadedBattle);

    /*
        Compare state. selectedIds is what the checkboxes hold, comparison the fetched and migrated
        battles, baselineId the control every other column is read against. The baseline is kept apart
        from the fetch so rebaselining an existing table costs nothing.
    */
    const [selectedIds, setSelectedIds] = useState([]);
    const [comparison, setComparison] = useState(null); //[{ id, name, summary, notes, settings, parties }]
    const [baselineId, setBaselineId] = useState("");
    const [comparing, setComparing] = useState(false);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            setBattles(await listSavedBattles());
            setError("");
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    const toggleSelected = (id) => setSelectedIds(ids =>
        ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]
    );

    const handleLoad = async (id) => {
        setError("");
        setBusy(true);
        try {
            const battle = await getSavedBattle(id);
            restoreBattle(battle.data, { id: battle._id, name: battle.name });
            navigate("/battle-calculator/battle-simulator");
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };

    const handleDelete = async (id) => {
        setError("");
        setBusy(true);
        setPendingDelete(null);
        try {
            await deleteSavedBattle(id);
            if (loadedBattle?.id === id) setLoadedBattle(null);
            setSelectedIds(ids => ids.filter(x => x !== id));
            setComparison(null);
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleCompare = async () => {
        setError("");
        if (selectedIds.length < 2) { setError("Pick at least two battles to compare."); return; }
        setComparing(true);
        try {
            const fetched = await Promise.all(selectedIds.map(id => getSavedBattle(id)));
            //Refuse the whole set rather than tabulating one battle a migration could not vouch for
            const migrated = fetched.map(b => ({ battle: b, result: migrateSnapshot(b.data) }));
            const refused = migrated.find(m => !m.result.ok);
            if (refused) {
                setComparison(null);
                setError(`Can't compare "${refused.battle.name}": ${refused.result.reason}`);
                return;
            }
            const rows = migrated.map(({ battle, result }) => ({
                id: battle._id,
                name: battle.name,
                summary: summarizeRecap(result.data?.recap, result.data?.battle?.parties),
                notes: result.notes,
                settings: result.data?.battle?.settings ?? {},
                parties: result.data?.battle?.parties ?? null,
            }));
            setComparison(rows);
            setBaselineId(rows[0].id);
        } catch (err) {
            setError(err.message);
        } finally {
            setComparing(false);
        }
    };

    const warnings = comparison ? comparisonWarnings(comparison, baselineId) : null;
    //Baseline first, so the control is where the eye starts and the deltas read left to right
    const columns = warnings ? [warnings.baseline, ...warnings.others] : [];
    const baseline = warnings?.baseline ?? null;

    const conditionNames = comparison
        ? [...new Set(comparison.flatMap(b => Object.keys(b.summary.byCondition)))]
        : [];
    const actors = comparison ? actorRows(comparison, baselineId) : [];

    //How a battle's actions were actually resolved, e.g. "Average" or "Average (14), Lucky rolls (3)"
    const describeModes = (summary) => {
        const used = Object.entries(summary.byDiceMode ?? {});
        if (used.length === 0) return "no actions";
        if (used.length === 1) return DICE_MODE_LABELS[used[0][0]] ?? used[0][0];
        return used
            .sort((x, y) => y[1] - x[1])
            .map(([mode, count]) => `${DICE_MODE_LABELS[mode] ?? mode} (${count})`)
            .join(", ");
    };

    //One metric row: the baseline's figure, then every other battle's figure with its delta beneath.
    //`read` takes the whole battle so per-actor rows can read something other than the summary.
    const metricRow = (key, label, read, indent = false) => {
        const baseValue = read(baseline);
        return (
            <tr key={key}>
                <td className={indent ? "ps-4" : undefined}>{label}</td>
                {columns.map(b => {
                    const value = read(b);
                    const diff = value - baseValue;
                    return (
                        <td key={b.id} className="text-end">
                            {value}
                            {b.id !== baseline.id && (
                                <div className="small" style={{ color: diff > 0 ? GAIN : diff < 0 ? LOSS : undefined }}>
                                    {diff > 0 ? "+" : ""}{diff}
                                </div>
                            )}
                        </td>
                    );
                })}
            </tr>
        );
    };

    return (
        <div className="container py-4" style={{ maxWidth: "1100px" }}>
            <h2 className="mb-3">Saved Battles</h2>

            {error && <div className="alert alert-danger py-2">{error}</div>}

            <p className="text-muted">Save battles from the simulator's Recap. Here you can load, compare, and delete them.</p>

            {/* Saved list */}
            <Card className="mb-4">
                <Card.Body>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="mb-0">Your battles</h5>
                        <span className="text-muted small">{battles.length}/{MAX_SAVED_BATTLES} slots used</span>
                    </div>
                    {loading ? (
                        <Spinner animation="border" size="sm" />
                    ) : battles.length === 0 ? (
                        <div className="text-muted">No saved battles yet.</div>
                    ) : (
                        <Table hover responsive variant="dark" className="align-middle mb-0">
                            <thead>
                                <tr>
                                    <th style={{ width: "1%" }}>Compare</th>
                                    <th>Name</th>
                                    <th>Saved</th>
                                    <th className="text-end">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {battles.map(b => (
                                    <tr key={b._id}>
                                        <td>
                                            <Form.Check
                                                type="checkbox"
                                                id={`cmp-${b._id}`}
                                                aria-label={`Include ${b.name} in the comparison`}
                                                checked={selectedIds.includes(b._id)}
                                                onChange={() => toggleSelected(b._id)}
                                            />
                                        </td>
                                        <td>{b.name}</td>
                                        <td className="text-muted small">{fmtDate(b.updatedAt || b.createdAt)}</td>
                                        <td className="text-end">
                                            <Button size="sm" variant="outline-success" className="me-2" disabled={busy} onClick={() => handleLoad(b._id)}>Load</Button>
                                            <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => setPendingDelete(b)}>Delete</Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>

            {/* Compare */}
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
                            <Button variant="success" onClick={handleCompare} disabled={comparing || selectedIds.length < 2}>
                                {comparing ? "Comparing..." : "Compare"}
                            </Button>
                        </Col>
                    </Row>

                    {comparison && (
                        <Row className="g-2 align-items-end mt-2">
                            <Col xs={12} md={6}>
                                <Form.Label className="small text-muted mb-1">Baseline</Form.Label>
                                <Form.Select value={baselineId} onChange={e => setBaselineId(e.target.value)}>
                                    {comparison.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                                </Form.Select>
                            </Col>
                        </Row>
                    )}

                    {warnings && warnings.invalidating.length > 0 && (
                        <div className="alert alert-danger py-2 mt-3 mb-0">
                            <div className="fw-semibold">Not directly comparable to the baseline.</div>
                            <div className="small">
                                These were recorded under settings that change what a damage number means, so their
                                totals are not the same quantity as the baseline's. Rerun one to match the other
                                before reading the difference.
                                <ul className="mb-0 mt-1">
                                    {warnings.invalidating.flatMap(w => w.diffs.map(d => (
                                        <li key={`${w.name}-${d.key}`}>
                                            <strong>{w.name}</strong> - {d.label}: {d.b} (baseline: {d.a})
                                        </li>
                                    )))}
                                </ul>
                            </div>
                        </div>
                    )}

                    {warnings && warnings.mixedMode.length > 0 && (
                        <div className="alert alert-danger py-2 mt-3 mb-0 small">
                            {warnings.mixedMode.map(b => (
                                <div key={b.id}>
                                    <strong>{b.name}</strong> switched dice mode part-way through ({describeModes(b.summary)}),
                                    so its own totals mix expected values with single rolls.
                                </div>
                            ))}
                        </div>
                    )}

                    {warnings && warnings.levelGaps.length > 0 && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            <span className="fw-semibold">Fought at a different level to the baseline.</span>
                            {warnings.levelGaps.map(w => (
                                <div key={w.name}>
                                    <strong>{w.name}</strong>: {w.gaps.map(g => `${g.side} average level ${g.b} vs ${g.a}`).join("; ")}
                                </div>
                            ))}
                            <div>Damage totals scale with level, so part of the difference is the level gap rather than the change you were testing.</div>
                        </div>
                    )}

                    {warnings && warnings.conduct.length > 0 && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            <div>Run differently to the baseline, though the numbers still mean the same thing:</div>
                            {warnings.conduct.map(w => (
                                <div key={w.name}>
                                    <strong>{w.name}</strong>: {w.diffs.map(d => `${d.label} (${d.b} vs ${d.a})`).join(", ")}
                                </div>
                            ))}
                        </div>
                    )}

                    {warnings && warnings.unmatched.length > 0 && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            {warnings.unmatched.map(b => (
                                <div key={b.id}>
                                    <strong>{b.name}:</strong> {b.summary.unmatchedActors.map(u => u.name).join(", ")}{" "}
                                    acted in this battle but {b.summary.unmatchedActors.length === 1 ? "is" : "are"} not in
                                    its saved parties. That damage is still in the totals, but its side comes from the
                                    recap alone, so the hero/foe split may not add up.
                                </div>
                            ))}
                        </div>
                    )}

                    {warnings && warnings.migrationNotes.length > 0 && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            {warnings.migrationNotes.flatMap(b =>
                                b.notes.map(n => <div key={`${b.id}-${n}`}><strong>{b.name}:</strong> {n}</div>)
                            )}
                        </div>
                    )}

                    {warnings && (
                        <Table bordered responsive variant="dark" className="mt-4 mb-0">
                            <thead>
                                <tr>
                                    <th>Metric</th>
                                    {columns.map(b => (
                                        <th key={b.id} className="text-end">
                                            {b.name}
                                            {b.id === baseline.id && <span className="badge bg-secondary ms-2">baseline</span>}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td className="text-muted small">Resolved as</td>
                                    {columns.map(b => <td key={b.id} className="text-end small">{describeModes(b.summary)}</td>)}
                                </tr>
                                {COMPARABILITY_SETTINGS.filter(s => s.key !== "diceMode").map(s => {
                                    const baseValue = s.format(baseline.settings?.[s.key]);
                                    return (
                                        <tr key={s.key}>
                                            <td className="text-muted small">{s.label}</td>
                                            {columns.map(b => {
                                                const value = s.format(b.settings?.[s.key]);
                                                const differs = b.id !== baseline.id && value !== baseValue;
                                                return <td key={b.id} className={`text-end small${differs ? " text-warning" : ""}`}>{value}</td>;
                                            })}
                                        </tr>
                                    );
                                })}

                                <tr><td colSpan={columns.length + 1} className="text-muted small pt-3">Results</td></tr>
                                {METRICS.map(m => metricRow(m.key, m.label, b => b.summary[m.key] ?? 0))}

                                <tr><td colSpan={columns.length + 1} className="text-muted small pt-3">Damage removed from the fight</td></tr>
                                {PREVENTED_METRICS.map(m => metricRow(m.key, m.label, b => b.summary[m.key] ?? 0, m.label.startsWith("...")))}

                                {conditionNames.length > 0 && (
                                    <tr><td colSpan={columns.length + 1} className="text-muted small pt-3">Damage added per condition</td></tr>
                                )}
                                {conditionNames.map(cond => metricRow(cond, cond, b => b.summary.byCondition[cond] ?? 0, true))}

                                {actors.length > 0 && (
                                    <tr><td colSpan={columns.length + 1} className="text-muted small pt-3">Damage dealt per actor</td></tr>
                                )}
                                {actors.map(a => metricRow(
                                    a.key,
                                    <span>
                                        {a.name}
                                        <span className="text-muted small ms-2">{a.side === "hero" ? "hero" : a.side === "foe" ? "foe" : "unplaced"}</span>
                                    </span>,
                                    b => a.damageByBattle[b.id] ?? 0,
                                    true,
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>

            <Modal show={!!pendingDelete} onHide={() => setPendingDelete(null)} centered>
                <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                    <Modal.Title>Delete battle</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-dark text-white">
                    Delete <strong>{pendingDelete?.name}</strong>? The recap and both parties go with it,
                    and there is no undo.
                </Modal.Body>
                <Modal.Footer className="bg-dark border-secondary">
                    <Button variant="secondary" onClick={() => setPendingDelete(null)} disabled={busy}>Keep it</Button>
                    <Button variant="danger" onClick={() => handleDelete(pendingDelete._id)} disabled={busy}>
                        {busy ? "Deleting..." : "Delete"}
                    </Button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default SavedBattles;
