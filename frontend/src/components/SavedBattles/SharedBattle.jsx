import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { Card, Table, Spinner, Button } from "react-bootstrap";
import { getSharedBattle } from "./savedBattlesApi";
import { previewBattle, summarizeRecap, migrateSnapshot, describeDiceModes } from "./battleSnapshot";
import { METRICS, PREVENTED_METRICS } from "./comparisonTable";
import { battleToJSON, downloadFile, safeFilename } from "./exportComparison";

/*
    The read-only view a share link opens. Public: no account, no session, nothing to load into a
    simulator. It exists so a result can be discussed with someone who does not use the app, which is
    otherwise a screenshot.

    Nothing here writes: there is no Load, because loading needs somewhere to load into.
*/
function SharedBattle() {
    const { token } = useParams();
    const [battle, setBattle] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const found = await getSharedBattle(token);
                if (!cancelled) setBattle(found);
            } catch (err) {
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [token]);

    if (loading) return <div className="container py-5"><Spinner animation="border" /></div>;

    if (error) {
        return (
            <div className="container py-5" style={{ maxWidth: "700px" }}>
                <h2>Shared battle</h2>
                <div className="alert alert-warning">{error}</div>
                <Link to="/">Go to the app</Link>
            </div>
        );
    }

    const preview = previewBattle(battle.data);
    const migrated = migrateSnapshot(battle.data);
    const summary = migrated.ok
        ? summarizeRecap(migrated.data?.recap, migrated.data?.battle?.parties)
        : null;

    return (
        <div className="container py-4" style={{ maxWidth: "900px" }}>
            <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                <div>
                    <h2 className="mb-1">{battle.name}</h2>
                    <div className="text-muted small">Shared battle, read only</div>
                </div>
                <Button
                    variant="outline-secondary"
                    size="sm"
                    onClick={() => downloadFile(`${safeFilename(battle.name)}.json`, "application/json", battleToJSON(battle))}
                >
                    Download JSON
                </Button>
            </div>

            {battle.notes && <p className="lead">{battle.notes}</p>}
            {(battle.tags ?? []).length > 0 && (
                <div className="mb-3 d-flex flex-wrap gap-1">
                    {battle.tags.map(t => <span key={t} className="badge bg-secondary">{t}</span>)}
                </div>
            )}

            {!preview.ok || !summary ? (
                <div className="alert alert-warning">{preview.reason ?? migrated.reason}</div>
            ) : (
                <>
                    {preview.notes.length > 0 && (
                        <div className="alert alert-warning py-2 small">
                            {preview.notes.map(n => <div key={n}>{n}</div>)}
                        </div>
                    )}

                    <Card className="mb-4">
                        <Card.Body>
                            <h5 className="mb-3">The fight</h5>
                            <div className="small">
                                <div><span className="text-muted">Heroes:</span> {preview.heroes.join(", ") || "nobody"}</div>
                                <div><span className="text-muted">Foes:</span> {preview.foes.join(", ") || "nobody"}</div>
                                <div><span className="text-muted">Resolved as:</span> {describeDiceModes(summary)}</div>
                            </div>
                        </Card.Body>
                    </Card>

                    <Card>
                        <Card.Body>
                            <h5 className="mb-3">What happened</h5>
                            <Table bordered responsive variant="dark" className="mb-0">
                                <tbody>
                                    {METRICS.map(m => (
                                        <tr key={m.key}>
                                            <td>{m.label}</td>
                                            <td className="text-end">{summary[m.key] ?? 0}</td>
                                        </tr>
                                    ))}
                                    <tr><td colSpan={2} className="text-muted small pt-3">Damage removed from the fight</td></tr>
                                    {PREVENTED_METRICS.map(m => (
                                        <tr key={m.key}>
                                            <td className={m.label.startsWith("...") ? "ps-4" : undefined}>{m.label}</td>
                                            <td className="text-end">{summary[m.key] ?? 0}</td>
                                        </tr>
                                    ))}
                                    {Object.keys(summary.byCondition).length > 0 && (
                                        <tr><td colSpan={2} className="text-muted small pt-3">Damage added per condition</td></tr>
                                    )}
                                    {Object.entries(summary.byCondition)
                                        .sort((a, b) => b[1] - a[1])
                                        .map(([name, damage]) => (
                                            <tr key={name}>
                                                <td className="text-capitalize ps-4">{name}</td>
                                                <td className="text-end">{damage}</td>
                                            </tr>
                                        ))}
                                    {Object.keys(summary.byActor).length > 0 && (
                                        <tr><td colSpan={2} className="text-muted small pt-3">Damage dealt per actor</td></tr>
                                    )}
                                    {Object.values(summary.byActor)
                                        .sort((a, b) => b.damage - a.damage)
                                        .map(a => (
                                            <tr key={a.id ?? a.name}>
                                                <td className="ps-4">
                                                    {a.name}
                                                    <span className="text-muted small ms-2">{a.side ?? "unplaced"}</span>
                                                </td>
                                                <td className="text-end">{a.damage}</td>
                                            </tr>
                                        ))}
                                </tbody>
                            </Table>
                        </Card.Body>
                    </Card>
                </>
            )}

            <p className="text-muted small mt-4">
                Built with the TTRPG battle simulator. <Link to="/">Open the app</Link> to run your own.
            </p>
        </div>
    );
}

export default SharedBattle;
