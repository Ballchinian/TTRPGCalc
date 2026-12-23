import { Fragment } from "react";
import { Table } from "react-bootstrap";
import { COMPARABILITY_SETTINGS } from "./battleComparison";
import { buildComparisonTable } from "./comparisonTable";
import { describeDiceModes } from "./recapMetrics";

const GAIN = "#5fbf6b";
const LOSS = "var(--app-danger)";

//One decimal is as much precision as a damage figure carries
const fmtNum = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/*
    The baseline's figure first, then every other battle's with its delta beneath. A null cell is one
    the current view cannot express.
*/
function MetricRow({ row, view }) {
    //Deltas in percent view are differences of shares, so they read as points
    const unit = view === "percent" ? "%" : "";
    const deltaUnit = view === "percent" ? " pts" : "";
    const baseValue = row.cells[0]?.value ?? null;
    return (
        <tr>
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
}

function SettingRow({ setting, columns, baseline }) {
    const baseValue = setting.format(baseline.settings?.[setting.key]);
    return (
        <tr>
            <td className="text-muted small">{setting.label}</td>
            {columns.map(b => {
                const value = setting.format(b.settings?.[setting.key]);
                const differs = b.id !== baseline.id && value !== baseValue;
                return <td key={b.id} className={`text-end small${differs ? " text-warning" : ""}`}>{value}</td>;
            })}
        </tr>
    );
}

function ComparisonGrid({ columns, baseline, view }) {
    return (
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
                {COMPARABILITY_SETTINGS.filter(s => s.key !== "diceMode").map(s => (
                    <SettingRow key={s.key} setting={s} columns={columns} baseline={baseline} />
                ))}

                {buildComparisonTable(columns, view).map(section => (
                    <Fragment key={section.title}>
                        <tr><td colSpan={columns.length + 1} className="text-muted small pt-3">{section.title}</td></tr>
                        {section.rows.map(row => <MetricRow key={row.key} row={row} view={view} />)}
                    </Fragment>
                ))}
            </tbody>
        </Table>
    );
}

export default ComparisonGrid;
