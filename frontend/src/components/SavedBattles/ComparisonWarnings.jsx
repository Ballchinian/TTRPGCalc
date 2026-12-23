import { describeDiceModes } from "./recapMetrics";

function ComparisonWarnings({ warnings, lengthsDiffer }) {
    return (
        <>
            {lengthsDiffer && (
                <div className="alert alert-info py-2 mt-3 mb-0 small">
                    These fights did not run the same number of rounds or actions, so the totals below
                    partly measure length. Read them per round or per action to take that out.
                </div>
            )}

            {warnings.invalidating.length > 0 && (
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

            {warnings.mixedMode.length > 0 && (
                <div className="alert alert-danger py-2 mt-3 mb-0 small">
                    {warnings.mixedMode.map(b => (
                        <div key={b.id}>
                            <strong>{b.name}</strong> switched dice mode part-way through ({describeDiceModes(b.summary)}),
                            so its own totals mix expected values with single rolls.
                        </div>
                    ))}
                </div>
            )}

            {warnings.levelGaps.length > 0 && (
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

            {warnings.conduct.length > 0 && (
                <div className="alert alert-warning py-2 mt-3 mb-0 small">
                    <div>Run differently to the baseline, though the numbers still mean the same thing:</div>
                    {warnings.conduct.map(w => (
                        <div key={w.name}>
                            <strong>{w.name}</strong>: {w.diffs.map(d => `${d.label} (${d.b} vs ${d.a})`).join(", ")}
                        </div>
                    ))}
                </div>
            )}

            {warnings.unmatched.length > 0 && (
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

            {warnings.migrationNotes.length > 0 && (
                <div className="alert alert-warning py-2 mt-3 mb-0 small">
                    {warnings.migrationNotes.flatMap(b =>
                        b.migrationNotes.map(n => <div key={`${b.id}-${n}`}><strong>{b.name}:</strong> {n}</div>)
                    )}
                </div>
            )}
        </>
    );
}

export default ComparisonWarnings;
