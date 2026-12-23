import { useState, useEffect, useCallback, Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { Card, Button, Form, Table, Spinner, Row, Col, Modal } from "react-bootstrap";
import {
    listSavedBattles, getSavedBattle, deleteSavedBattle, updateSavedBattle, createSavedBattle,
    shareSavedBattle, unshareSavedBattle, shareLinkFor,
    MAX_SAVED_BATTLES, MAX_TAGS, parseTags,
} from "./savedBattlesApi";
import { restoreBattle, hasUnsavedChanges } from "./battleSnapshot";
import { comparisonWarnings, METRIC_VIEWS, COMPARABILITY_SETTINGS } from "./battleComparison";
import { summarizeRecap, previewBattle, describeDiceModes } from "./recapMetrics";
import { migrateSnapshot } from "./snapshotMigration";
import { buildComparisonTable } from "./comparisonTable";
import { comparisonToCSV, comparisonToJSON, battleToJSON, downloadFile, safeFilename } from "./exportComparison";
import { useBattleStore } from "../../store/battleStore";

const SIMULATOR_PATH = "/battle-calculator/battle-simulator";
const EXAMPLE_PATH = "/example-battle";

const fmtDate = (d) => (d ? new Date(d).toLocaleString() : "");

//A party as a readable line, trimmed so a six-strong side does not wrap the list open
const namesLine = (names) => {
    if (names.length === 0) return "nobody";
    if (names.length <= 4) return names.join(", ");
    return `${names.slice(0, 4).join(", ")} and ${names.length - 4} more`;
};

//The expanded row under a battle: loading, the reason it cannot be read, or what is in it
function renderPreview(state) {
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

const GAIN = "#5fbf6b";
const LOSS = "var(--app-danger)";

//Whole numbers stay whole; anything a division produced gets one decimal, which is as much precision
//as a damage figure carries
const fmtNum = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function SavedBattles() {
    const navigate = useNavigate();
    const [battles, setBattles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    //The battle the delete confirmation is asking about; null when the dialog is closed
    const [pendingDelete, setPendingDelete] = useState(null);
    //The battle whose name, notes and tags are being edited, plus the in-progress values. Editing here
    //rather than only at save time means a run can be annotated without loading it and losing the
    //battle currently in progress.
    const [editing, setEditing] = useState(null);
    const [editFields, setEditFields] = useState({ name: "", notes: "", tags: "" });
    //Previews are fetched the first time a row is expanded and kept after that:
    //{ [id]: { loading, error, data } }
    const [previews, setPreviews] = useState({});
    const [expanded, setExpanded] = useState([]);
    //The battle a load is waiting on confirmation for, because loading it would discard unsaved work
    const [pendingLoad, setPendingLoad] = useState(null);
    //Which battle's share link was just copied, so the button can say so without a toast system
    const [copiedId, setCopiedId] = useState("");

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
    const [comparison, setComparison] = useState(null); //[{ id, name, summary, notes, tags, settings, parties }]
    const [baselineId, setBaselineId] = useState("");
    const [comparing, setComparing] = useState(false);
    //Which scaling the figures are read at: raw totals, per round, per action, or share of damage
    const [view, setView] = useState("total");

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

    const copyName = (name) => {
        const taken = new Set(battles.map(b => b.name));
        if (!taken.has(`${name} (copy)`)) return `${name} (copy)`;
        let n = 2;
        while (taken.has(`${name} (copy ${n})`)) n += 1;
        return `${name} (copy ${n})`;
    };

    /*
        Forks a saved battle into its own slot. The point is the workflow the app exists for: keep the
        run with the Fear, branch it, rerun without, and compare the two. Copying client side keeps the
        slot cap and the payload limits on one path rather than adding a second way to create a battle.
    */
    const handleDuplicate = async (battle) => {
        setError("");
        setBusy(true);
        try {
            const full = await getSavedBattle(battle._id);
            await createSavedBattle(copyName(battle.name), full.data, {
                notes: full.notes ?? "",
                tags: full.tags ?? [],
            });
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const requestLoad = (battle) => {
        if (hasUnsavedChanges()) { setPendingLoad(battle); return; }
        handleLoad(battle._id);
    };

    const handleLoad = async (id) => {
        setError("");
        setPendingLoad(null);
        setBusy(true);
        try {
            const battle = await getSavedBattle(id);
            restoreBattle(battle.data, { id: battle._id, name: battle.name });
            navigate(SIMULATOR_PATH);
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

    /*
        Expanding a row reads enough of the battle to recognise it without loading it over whatever is
        in progress. The fetch happens once per battle and the result is kept, so collapsing and
        reopening a row costs nothing.
    */
    const toggleExpanded = async (id) => {
        if (expanded.includes(id)) { setExpanded(ids => ids.filter(x => x !== id)); return; }
        setExpanded(ids => [...ids, id]);
        if (previews[id]) return;

        setPreviews(p => ({ ...p, [id]: { loading: true } }));
        try {
            const battle = await getSavedBattle(id);
            const preview = previewBattle(battle.data);
            //The battle is kept beside its preview so exporting it does not fetch the same blob again
            setPreviews(p => ({
                ...p,
                [id]: preview.ok ? { data: preview, battle } : { error: preview.reason, battle },
            }));
        } catch (err) {
            setPreviews(p => ({ ...p, [id]: { error: err.message } }));
        }
    };

    const handleShare = async (id) => {
        setError("");
        setBusy(true);
        try {
            await shareSavedBattle(id);
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleUnshare = async (id) => {
        setError("");
        setBusy(true);
        try {
            await unshareSavedBattle(id);
            await refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const copyLink = async (id, token) => {
        try {
            await navigator.clipboard.writeText(shareLinkFor(token));
            setCopiedId(id);
        } catch {
            //Clipboard access can be refused; the link is on screen to copy by hand either way
            setError("Could not copy automatically - the link is shown above.");
        }
    };

    //Exports the battle already fetched for its preview, so this never refetches the blob
    const downloadBattle = (battle) => {
        const stored = previews[battle._id]?.battle;
        if (!stored) return;
        downloadFile(`${safeFilename(battle.name)}.json`, "application/json", battleToJSON(stored));
    };

    const openEditor = (battle) => {
        setEditing(battle);
        setEditFields({ name: battle.name, notes: battle.notes ?? "", tags: (battle.tags ?? []).join(", ") });
    };

    const handleSaveEdits = async () => {
        setError("");
        if (!editFields.name.trim()) { setError("A battle needs a name."); return; }
        setBusy(true);
        try {
            //No data field, so the recorded fight is left exactly as it was
            await updateSavedBattle(editing._id, {
                name: editFields.name.trim(),
                notes: editFields.notes,
                tags: parseTags(editFields.tags),
            });
            setEditing(null);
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
                migrationNotes: result.notes,
                notes: battle.notes ?? "",
                tags: battle.tags ?? [],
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

    //Rows are built once and shared with the exports, so a CSV can never hold a figure the table does not
    const table = warnings ? buildComparisonTable(columns, view) : [];
    //Totals quietly favour the longer fight, so say so rather than letting the table imply otherwise
    const lengthsDiffer = comparison
        ? new Set(comparison.map(b => b.summary.rounds)).size > 1 || new Set(comparison.map(b => b.summary.actions)).size > 1
        : false;

    //Suffix on the value; deltas in percent view are differences of shares, so they read as points
    const unit = view === "percent" ? "%" : "";
    const deltaUnit = view === "percent" ? " pts" : "";

    /*
        One row of the built table: the baseline's figure first, then every other battle's figure with
        its delta against the baseline beneath. Cells arrive already rescaled for the current view, or
        null where that view cannot express the figure, which shows as a dash.
    */
    const metricRow = (row) => {
        const baseValue = row.cells[0]?.value ?? null;
        return (
            <tr key={row.key}>
                <td className={row.indent ? "ps-4" : undefined}>
                    {row.label}
                    {row.note && <span className="text-muted small ms-2">{row.note}</span>}
                </td>
                {row.cells.map((cell, i) => {
                    if (cell.value === null) return <td key={cell.battleId} className="text-end text-muted">-</td>;
                    const diff = baseValue === null ? null : cell.value - baseValue;
                    return (
                        <td key={cell.battleId} className="text-end">
                            {fmtNum(cell.value)}{unit}
                            {i > 0 && diff !== null && (
                                <div className="small" style={{ color: diff > 0 ? GAIN : diff < 0 ? LOSS : undefined }}>
                                    {diff > 0 ? "+" : ""}{fmtNum(diff)}{deltaUnit}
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
                        <div>
                            <div className="fw-semibold mb-1">No saved battles yet</div>
                            <div className="text-muted">
                                Save one from <strong>Save Battle</strong> in the simulator, then rewind, change the
                                one thing you are testing, and save that as a second battle. Tick two or more here and
                                they line up in a table: damage per round, per action, and per combatant, all read
                                against whichever you set as the baseline.
                            </div>
                            <div className="d-flex flex-wrap gap-2 mt-2">
                                <Button variant="secondary" size="sm" onClick={() => navigate(SIMULATOR_PATH)}>
                                    ↪ Go to the simulator
                                </Button>
                                {/* A worked comparison is easier to recognise than to describe, and the
                                    example is a battle that has already been through this table. */}
                                <Button variant="outline-info" size="sm" onClick={() => navigate(EXAMPLE_PATH)}>
                                    See an example battle
                                </Button>
                            </div>
                        </div>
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
                                    <Fragment key={b._id}>
                                    <tr>
                                        <td>
                                            <Form.Check
                                                type="checkbox"
                                                id={`cmp-${b._id}`}
                                                aria-label={`Include ${b.name} in the comparison`}
                                                checked={selectedIds.includes(b._id)}
                                                onChange={() => toggleSelected(b._id)}
                                            />
                                        </td>
                                        <td>
                                            <div>
                                                <Button
                                                    size="sm"
                                                    variant="link"
                                                    className="p-0 me-2 text-decoration-none"
                                                    aria-expanded={expanded.includes(b._id)}
                                                    aria-label={`Preview ${b.name}`}
                                                    onClick={() => toggleExpanded(b._id)}
                                                >
                                                    {expanded.includes(b._id) ? "-" : "+"}
                                                </Button>
                                                {b.name}
                                            </div>
                                            {b.notes && <div className="text-muted small">{b.notes}</div>}
                                            {(b.tags ?? []).length > 0 && (
                                                <div className="mt-1 d-flex flex-wrap gap-1">
                                                    {b.tags.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
                                                </div>
                                            )}
                                        </td>
                                        <td className="text-muted small">{fmtDate(b.updatedAt || b.createdAt)}</td>
                                        <td className="text-end text-nowrap">
                                            <Button size="sm" variant="outline-success" className="me-2" disabled={busy} onClick={() => requestLoad(b)}>Load</Button>
                                            <Button size="sm" variant="outline-secondary" className="me-2" disabled={busy || battles.length >= MAX_SAVED_BATTLES} onClick={() => handleDuplicate(b)}>Duplicate</Button>
                                            <Button size="sm" variant="outline-secondary" className="me-2" disabled={busy} onClick={() => openEditor(b)}>Edit</Button>
                                            <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => setPendingDelete(b)}>Delete</Button>
                                        </td>
                                    </tr>
                                    {expanded.includes(b._id) && (
                                        <tr>
                                            <td colSpan={4} className="bg-black bg-opacity-25">
                                                {renderPreview(previews[b._id])}
                                                <div className="mt-3 d-flex flex-wrap gap-2 align-items-center">
                                                    <Button
                                                        size="sm"
                                                        variant="outline-secondary"
                                                        disabled={!previews[b._id]?.battle}
                                                        onClick={() => downloadBattle(b)}
                                                    >
                                                        Download JSON
                                                    </Button>
                                                    {b.shareToken ? (
                                                        <>
                                                            <Button size="sm" variant="outline-secondary" disabled={busy} onClick={() => copyLink(b._id, b.shareToken)}>
                                                                {copiedId === b._id ? "Copied" : "Copy share link"}
                                                            </Button>
                                                            <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => handleUnshare(b._id)}>
                                                                Stop sharing
                                                            </Button>
                                                            <code className="small text-muted text-break">{shareLinkFor(b.shareToken)}</code>
                                                        </>
                                                    ) : (
                                                        <Button size="sm" variant="outline-secondary" disabled={busy} onClick={() => handleShare(b._id)}>
                                                            Create share link
                                                        </Button>
                                                    )}
                                                </div>
                                                {b.shareToken && (
                                                    <div className="text-muted small mt-2">
                                                        Anyone with this link can read this battle without an account. Stop sharing to
                                                        revoke it.
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    )}
                                    </Fragment>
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
                    )}

                    {warnings && lengthsDiffer && view === "total" && (
                        <div className="alert alert-info py-2 mt-3 mb-0 small">
                            These fights did not run the same number of rounds or actions, so the totals below
                            partly measure length. Read them per round or per action to take that out.
                        </div>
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
                                    <strong>{b.name}</strong> switched dice mode part-way through ({describeDiceModes(b.summary)}),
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
                                b.migrationNotes.map(n => <div key={`${b.id}-${n}`}><strong>{b.name}:</strong> {n}</div>)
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
                                {columns.some(b => b.notes) && (
                                    <tr>
                                        <td className="text-muted small">What was tested</td>
                                        {columns.map(b => <td key={b.id} className="small">{b.notes || <span className="text-muted">-</span>}</td>)}
                                    </tr>
                                )}
                                {columns.some(b => b.tags.length > 0) && (
                                    <tr>
                                        <td className="text-muted small">Tags</td>
                                        {columns.map(b => (
                                            <td key={b.id} className="small">
                                                <span className="d-flex flex-wrap gap-1 justify-content-end">
                                                    {b.tags.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
                                                </span>
                                            </td>
                                        ))}
                                    </tr>
                                )}
                                <tr>
                                    <td className="text-muted small">Resolved as</td>
                                    {columns.map(b => <td key={b.id} className="text-end small">{describeDiceModes(b.summary)}</td>)}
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

                                {table.map(section => (
                                    <Fragment key={section.title}>
                                        <tr><td colSpan={columns.length + 1} className="text-muted small pt-3">{section.title}</td></tr>
                                        {section.rows.map(metricRow)}
                                    </Fragment>
                                ))}
                            </tbody>
                        </Table>
                    )}
                </Card.Body>
            </Card>

            <Modal show={!!pendingLoad} onHide={() => setPendingLoad(null)} centered>
                <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                    <Modal.Title>Load over unsaved work?</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-dark text-white">
                    <p>
                        The battle in progress has changes that are not in any saved slot. Loading{" "}
                        <strong>{pendingLoad?.name}</strong> replaces it, and there is no undo.
                    </p>
                    <p className="text-muted small mb-0">
                        To keep it, cancel and save it from the simulator's Recap first. Duplicating a battle
                        here is the safe way to branch a run without touching what is loaded.
                    </p>
                </Modal.Body>
                <Modal.Footer className="bg-dark border-secondary">
                    <Button variant="secondary" onClick={() => setPendingLoad(null)} disabled={busy}>Cancel</Button>
                    <Button variant="danger" onClick={() => handleLoad(pendingLoad._id)} disabled={busy}>Discard and load</Button>
                </Modal.Footer>
            </Modal>

            <Modal show={!!editing} onHide={() => setEditing(null)} centered>
                <Modal.Header closeButton closeVariant="white" className="bg-dark text-white border-secondary">
                    <Modal.Title>Edit battle</Modal.Title>
                </Modal.Header>
                <Modal.Body className="bg-dark text-white">
                    <Form.Group className="mb-3">
                        <Form.Label className="small text-muted mb-1">Name</Form.Label>
                        <Form.Control
                            value={editFields.name}
                            onChange={e => setEditFields(f => ({ ...f, name: e.target.value }))}
                            autoFocus
                        />
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label className="small text-muted mb-1">What were you testing?</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={3}
                            maxLength={1000}
                            placeholder="e.g. same party, no Fear this time, to see what the debuff was worth"
                            value={editFields.notes}
                            onChange={e => setEditFields(f => ({ ...f, notes: e.target.value }))}
                        />
                    </Form.Group>
                    <Form.Group>
                        <Form.Label className="small text-muted mb-1">Tags</Form.Label>
                        <Form.Control
                            placeholder="comma separated, e.g. control, fear, level 5"
                            value={editFields.tags}
                            onChange={e => setEditFields(f => ({ ...f, tags: e.target.value }))}
                        />
                        <Form.Text className="text-muted">Up to {MAX_TAGS}. The recorded fight is not touched.</Form.Text>
                    </Form.Group>
                </Modal.Body>
                <Modal.Footer className="bg-dark border-secondary">
                    <Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
                    <Button variant="success" onClick={handleSaveEdits} disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
                </Modal.Footer>
            </Modal>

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
