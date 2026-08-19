import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Card, Button, Form, Table, Spinner, Row, Col, Modal } from "react-bootstrap";
import { listSavedBattles, getSavedBattle, deleteSavedBattle, MAX_SAVED_BATTLES } from "./savedBattlesApi";
import {
    restoreBattle, summarizeRecap, migrateSnapshot,
    compareSettings, compareLevels, COMPARABILITY_SETTINGS, DICE_MODE_LABELS,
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

    //Compare state: two selected ids and their fetched summaries
    const [aId, setAId] = useState("");
    const [bId, setBId] = useState("");
    const [comparison, setComparison] = useState(null); //{ a:{name,summary}, b:{name,summary} }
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
            if (aId === id) setAId("");
            if (bId === id) setBId("");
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
        if (!aId || !bId || aId === bId) { setError("Pick two different battles to compare."); return; }
        setComparing(true);
        try {
            const [a, b] = await Promise.all([getSavedBattle(aId), getSavedBattle(bId)]);
            //Refuse the pair outright rather than tabulating one battle a migration could not vouch for
            const [ma, mb] = [migrateSnapshot(a.data), migrateSnapshot(b.data)];
            const refused = !ma.ok ? { name: a.name, reason: ma.reason } : !mb.ok ? { name: b.name, reason: mb.reason } : null;
            if (refused) {
                setComparison(null);
                setError(`Can't compare "${refused.name}": ${refused.reason}`);
                return;
            }
            setComparison({
                a: { name: a.name, summary: summarizeRecap(ma.data?.recap, ma.data?.battle?.parties), notes: ma.notes, settings: ma.data?.battle?.settings ?? {}, parties: ma.data?.battle?.parties ?? null },
                b: { name: b.name, summary: summarizeRecap(mb.data?.recap, mb.data?.battle?.parties), notes: mb.notes, settings: mb.data?.battle?.settings ?? {}, parties: mb.data?.battle?.parties ?? null },
            });
        } catch (err) {
            setError(err.message);
        } finally {
            setComparing(false);
        }
    };

    const conditionNames = comparison
        ? [...new Set([...Object.keys(comparison.a.summary.byCondition), ...Object.keys(comparison.b.summary.byCondition)])]
        : [];

    //Settings differences between the two, and any battle that switched dice mode part-way through
    const settingDiffs = comparison ? compareSettings(comparison.a.settings, comparison.b.settings) : [];
    const invalidating = settingDiffs.filter(d => d.kind === "units");
    const mixedMode = comparison
        ? [comparison.a, comparison.b].filter(s => Object.keys(s.summary.byDiceMode ?? {}).length > 1)
        : [];
    const levelGaps = comparison ? compareLevels(comparison.a.parties, comparison.b.parties) : [];

    //How each battle's actions were actually resolved, e.g. "Average" or "Average (14), Lucky rolls (3)"
    const describeModes = (summary) => {
        const used = Object.entries(summary.byDiceMode ?? {});
        if (used.length === 0) return "no actions";
        if (used.length === 1) return DICE_MODE_LABELS[used[0][0]] ?? used[0][0];
        return used
            .sort((x, y) => y[1] - x[1])
            .map(([mode, count]) => `${DICE_MODE_LABELS[mode] ?? mode} (${count})`)
            .join(", ");
    };

    return (
        <div className="container py-4" style={{ maxWidth: "900px" }}>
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
                                <tr><th>Name</th><th>Saved</th><th className="text-end">Actions</th></tr>
                            </thead>
                            <tbody>
                                {battles.map(b => (
                                    <tr key={b._id}>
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
                    <h5 className="mb-3">Compare two battles</h5>
                    <Row className="g-2 align-items-end">
                        <Col>
                            <Form.Label className="small text-muted mb-1">Battle A</Form.Label>
                            <Form.Select value={aId} onChange={e => setAId(e.target.value)}>
                                <option value="">-- select --</option>
                                {battles.map(b => <option key={b._id} value={b._id}>{b.name}</option>)}
                            </Form.Select>
                        </Col>
                        <Col>
                            <Form.Label className="small text-muted mb-1">Battle B</Form.Label>
                            <Form.Select value={bId} onChange={e => setBId(e.target.value)}>
                                <option value="">-- select --</option>
                                {battles.map(b => <option key={b._id} value={b._id}>{b.name}</option>)}
                            </Form.Select>
                        </Col>
                        <Col xs="auto">
                            <Button variant="success" onClick={handleCompare} disabled={comparing || battles.length < 2}>
                                {comparing ? "Comparing..." : "Compare"}
                            </Button>
                        </Col>
                    </Row>

                    {comparison && invalidating.length > 0 && (
                        <div className="alert alert-danger py-2 mt-3 mb-0">
                            <div className="fw-semibold">These two battles are not directly comparable.</div>
                            <div className="small">
                                They were recorded under settings that change what a damage number means, so the
                                totals below are not the same quantity. Rerun one to match the other before reading
                                the difference.
                                <ul className="mb-0 mt-1">
                                    {invalidating.map(d => (
                                        <li key={d.key}>{d.label}: <strong>{d.a}</strong> vs <strong>{d.b}</strong></li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    )}

                    {comparison && mixedMode.length > 0 && (
                        <div className="alert alert-danger py-2 mt-3 mb-0 small">
                            {mixedMode.map(s => (
                                <div key={s.name}>
                                    <strong>{s.name}</strong> switched dice mode part-way through ({describeModes(s.summary)}),
                                    so its own totals mix expected values with single rolls.
                                </div>
                            ))}
                        </div>
                    )}

                    {comparison && levelGaps.length > 0 && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            <span className="fw-semibold">Fought at different levels.</span>{" "}
                            {levelGaps.map(g => `${g.side} average level ${g.a} vs ${g.b}`).join("; ")}. Damage
                            totals scale with level, so the difference below is partly the level gap rather than
                            the change you were testing.
                        </div>
                    )}

                    {comparison && settingDiffs.some(d => d.kind === "conduct") && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            Run differently, though the numbers still mean the same thing:{" "}
                            {settingDiffs.filter(d => d.kind === "conduct")
                                .map(d => `${d.label} (${d.a} vs ${d.b})`).join(", ")}
                        </div>
                    )}

                    {comparison && [comparison.a, comparison.b].some(s => s.summary.unmatchedActors.length > 0) && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            {[comparison.a, comparison.b].filter(s => s.summary.unmatchedActors.length > 0).map(s => (
                                <div key={s.name}>
                                    <strong>{s.name}:</strong> {s.summary.unmatchedActors.map(u => u.name).join(", ")}{" "}
                                    acted in this battle but {s.summary.unmatchedActors.length === 1 ? "is" : "are"} not in
                                    its saved parties. That damage is still in the totals, but its side comes from the
                                    recap alone, so the hero/foe split may not add up.
                                </div>
                            ))}
                        </div>
                    )}

                    {comparison && [comparison.a, comparison.b].some(s => s.notes?.length > 0) && (
                        <div className="alert alert-warning py-2 mt-3 mb-0 small">
                            {[comparison.a, comparison.b].flatMap(s =>
                                (s.notes ?? []).map(n => <div key={`${s.name}-${n}`}><strong>{s.name}:</strong> {n}</div>)
                            )}
                        </div>
                    )}

                    {comparison && (
                        <Table bordered responsive variant="dark" className="mt-4 mb-0">
                            <thead>
                                <tr>
                                    <th>Metric</th>
                                    <th className="text-end">{comparison.a.name}</th>
                                    <th className="text-end">{comparison.b.name}</th>
                                    <th className="text-end">Δ (B - A)</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td className="text-muted small">Resolved as</td>
                                    <td className="text-end small">{describeModes(comparison.a.summary)}</td>
                                    <td className="text-end small">{describeModes(comparison.b.summary)}</td>
                                    <td />
                                </tr>
                                {COMPARABILITY_SETTINGS.filter(s => s.key !== "diceMode").map(s => {
                                    const av = s.format(comparison.a.settings?.[s.key]);
                                    const bv = s.format(comparison.b.settings?.[s.key]);
                                    return (
                                        <tr key={s.key}>
                                            <td className="text-muted small">{s.label}</td>
                                            <td className="text-end small">{av}</td>
                                            <td className="text-end small">{bv}</td>
                                            <td className="text-end small">
                                                {av !== bv && <span className="text-warning">differs</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                                <tr><td colSpan={4} className="text-muted small pt-3">Results</td></tr>
                                {METRICS.map(m => {
                                    const av = comparison.a.summary[m.key] ?? 0;
                                    const bv = comparison.b.summary[m.key] ?? 0;
                                    const diff = bv - av;
                                    return (
                                        <tr key={m.key}>
                                            <td>{m.label}</td>
                                            <td className="text-end">{av}</td>
                                            <td className="text-end">{bv}</td>
                                            <td className="text-end" style={{ color: diff > 0 ? "#5fbf6b" : diff < 0 ? "var(--app-danger)" : undefined }}>
                                                {diff > 0 ? "+" : ""}{diff}
                                            </td>
                                        </tr>
                                    );
                                })}
                                <tr><td colSpan={4} className="text-muted small pt-3">Damage removed from the fight</td></tr>
                                {PREVENTED_METRICS.map(m => {
                                    const av = comparison.a.summary[m.key] ?? 0;
                                    const bv = comparison.b.summary[m.key] ?? 0;
                                    const diff = bv - av;
                                    return (
                                        <tr key={m.key}>
                                            <td className={m.label.startsWith("...") ? "ps-4" : undefined}>{m.label}</td>
                                            <td className="text-end">{av}</td>
                                            <td className="text-end">{bv}</td>
                                            <td className="text-end" style={{ color: diff > 0 ? "#5fbf6b" : diff < 0 ? "var(--app-danger)" : undefined }}>
                                                {diff > 0 ? "+" : ""}{diff}
                                            </td>
                                        </tr>
                                    );
                                })}

                                {conditionNames.length > 0 && (
                                    <tr><td colSpan={4} className="text-muted small pt-3">Damage added per condition</td></tr>
                                )}
                                {conditionNames.map(cond => {
                                    const av = comparison.a.summary.byCondition[cond] ?? 0;
                                    const bv = comparison.b.summary.byCondition[cond] ?? 0;
                                    const diff = bv - av;
                                    return (
                                        <tr key={cond}>
                                            <td className="text-capitalize ps-4">{cond}</td>
                                            <td className="text-end">{av}</td>
                                            <td className="text-end">{bv}</td>
                                            <td className="text-end" style={{ color: diff > 0 ? "#5fbf6b" : diff < 0 ? "var(--app-danger)" : undefined }}>
                                                {diff > 0 ? "+" : ""}{diff}
                                            </td>
                                        </tr>
                                    );
                                })}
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
