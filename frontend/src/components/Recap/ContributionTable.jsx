import { useState, useMemo, Fragment } from "react";
import { Table, OverlayTrigger, Tooltip } from "react-bootstrap";
import { contributionByActor } from "./recapContribution";

const rowStyle = { cursor: "pointer", userSelect: "none" };
const conditionRowStyle = { fontSize: "0.85em" };

const COLUMNS = [
    { key: "dealt", label: "Dealt", help: "Damage this combatant's own actions did." },
    { key: "enabledOthers", label: "Enabled", help: "Damage other combatants' actions gained from conditions this one applied." },
    { key: "enabledSelf", label: "Own gain", help: "Damage this combatant's own later actions gained from conditions it applied." },
    { key: "prevented", label: "Prevented", help: "Damage taken off the board by conditions this combatant applied. Resistance and temp HP are not counted here: they belong to the creature that has them." },
];

function conditionLine(cond) {
    const parts = [];
    if (cond.appliedRound !== null) parts.push(`round ${cond.appliedRound}`);
    if (cond.appliedByAction) parts.push(cond.appliedByAction);
    if (cond.onName) parts.push(`on ${cond.onName}`);
    return parts.join(", ");
}

/*
    Actor-first reading of the whole recap. One row per combatant, expanding to the conditions they
    applied and what each one was worth.
*/
function ContributionTable({ recapHistory, onTraceCondition }) {
    const [open, setOpen] = useState(() => new Set());
    const { actors, unattributed } = useMemo(() => contributionByActor(recapHistory), [recapHistory]);

    if (actors.length === 0) return <p className="text-muted">Nothing to attribute yet.</p>;

    const toggle = (key) => setOpen(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    return (
        <>
            <Table hover responsive variant="dark" size="sm" className="align-middle">
                <thead>
                    <tr>
                        <th>Combatant</th>
                        {COLUMNS.map(col => (
                            <th key={col.key} className="text-end">
                                <OverlayTrigger placement="top" overlay={<Tooltip id={`tt-col-${col.key}`}>{col.help}</Tooltip>}>
                                    <span style={{ cursor: "help" }}>{col.label}</span>
                                </OverlayTrigger>
                            </th>
                        ))}
                        <th className="text-end">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {actors.map(actor => {
                        const expanded = open.has(actor.key);
                        return (
                            <Fragment key={actor.key}>
                                <tr style={rowStyle} onClick={() => toggle(actor.key)}>
                                    <td>
                                        <span className="me-2 text-muted">{expanded ? "▾" : "▸"}</span>
                                        <span className={actor.side === "foe" ? "text-danger" : "text-success"}>{actor.name}</span>
                                        {actor.conditions.length > 0 && (
                                            <span className="text-muted ms-2" style={conditionRowStyle}>
                                                {actor.conditions.length} condition{actor.conditions.length === 1 ? "" : "s"}
                                            </span>
                                        )}
                                    </td>
                                    {COLUMNS.map(col => (
                                        <td key={col.key} className="text-end">{actor[col.key] === 0 ? <span className="text-muted">-</span> : actor[col.key]}</td>
                                    ))}
                                    <td className="text-end text-muted">{actor.actions}</td>
                                </tr>

                                {expanded && actor.conditions.length === 0 && (
                                    <tr style={conditionRowStyle}>
                                        <td colSpan={COLUMNS.length + 2} className="text-muted ps-4">Applied no conditions.</td>
                                    </tr>
                                )}

                                {expanded && actor.conditions.length > 0 && (
                                    <tr style={conditionRowStyle}>
                                        <td colSpan={COLUMNS.length + 2} className="text-muted ps-4">
                                            Click a condition to follow it through the fight.
                                        </td>
                                    </tr>
                                )}

                                {expanded && actor.conditions.map(cond => (
                                    <tr
                                        key={cond.key}
                                        style={{ ...conditionRowStyle, ...rowStyle }}
                                        onClick={() => onTraceCondition?.(cond.key)}
                                        title="Follow this condition through the fight"
                                    >
                                        <td className="ps-4 text-muted">
                                            <span className="text-capitalize text-warning-emphasis">
                                                {cond.conditionName}{cond.level > 1 ? ` ${cond.level}` : ""}
                                            </span>
                                            <span className="ms-2">{conditionLine(cond)}</span>
                                        </td>
                                        <td />
                                        <td className="text-end">{cond.worth > 0 ? cond.worth : <span className="text-muted">-</span>}</td>
                                        <td />
                                        <td className="text-end">{cond.prevented > 0 ? cond.prevented : <span className="text-muted">-</span>}</td>
                                        <td />
                                    </tr>
                                ))}
                            </Fragment>
                        );
                    })}
                </tbody>
            </Table>

            {unattributed.length > 0 && (
                <div className="text-muted" style={conditionRowStyle}>
                    <div className="fw-semibold">Credited to nobody</div>
                    {unattributed.map(row => (
                        <div key={row.key}>
                            {row.label} moved {row.enabled} damage on and {row.prevented} off the board.
                        </div>
                    ))}
                    <div>Nobody spent a turn on these, so they belong to no combatant's total.</div>
                </div>
            )}
        </>
    );
}

export default ContributionTable;
