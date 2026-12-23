import { Card, Table } from "react-bootstrap";
import { previewBattle, summarizeRecap, describeDiceModes } from "./recapMetrics";
import { migrateSnapshot } from "./snapshotMigration";
import { METRICS, PREVENTED_METRICS } from "./comparisonTable";

/*
    A saved battle read on its own, with nothing to load it into: who fought, and what the fight came
    to. Shared by the public share link and the built-in example, which are the two places a battle is
    read by someone who has no simulator to open it in.

    Read only by nature rather than by restraint. Everything here comes out of the stored snapshot, so
    a battle the migration refuses says so instead of showing plausible numbers.
*/
function BattleReadout({ data }) {
    const preview = previewBattle(data);
    const migrated = migrateSnapshot(data);
    const summary = migrated.ok ? summarizeRecap(migrated.data?.recap, migrated.data?.battle?.parties) : null;

    if (!preview.ok || !summary) {
        return <div className="alert alert-warning">{preview.reason ?? migrated.reason}</div>;
    }

    return (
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
    );
}

export default BattleReadout;
