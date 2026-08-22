import { Form, Button, OverlayTrigger, Tooltip } from "react-bootstrap";
import { PROFICIENCY_RANKS, ABILITY_LABELS, DERIVED_STATS } from "../../utils/proficiency";

//A modifier reads as +9 and a DC as 25; the two sit next to each other on the sheet and are never
//the same kind of number, so the sign is what tells them apart at a glance.
const formatStat = (name, value) => {
    if (!Number.isFinite(Number(value))) return "-";
    const n = Number(value);
    return DERIVED_STATS[name]?.base ? String(n) : `${n >= 0 ? "+" : ""}${n}`;
};

/*
    One stat the builder can work out: the rank it was trained to, the ability it is built from, and
    the number that falls out of the two. The pencil pins the stat to a typed value instead, which is
    the failsafe for a build the sheet cannot describe (an item bonus, a homebrew feat, a monster).
    While pinned the rank is still editable and still saved, so unpinning picks the build back up.
*/
export function DerivedStatRow({ name, label, tooltip, rank, onRank, value, derived, manual, onManual, onValue, error, dcAbility, showBuild }) {
    const def = DERIVED_STATS[name] ?? {};
    const abilityKey = def.ability ?? dcAbility;
    const labelText = (
        <>
            {label ?? def.label ?? name}
            {abilityKey && <span className="text-muted"> ({ABILITY_LABELS[abilityKey]})</span>}
        </>
    );
    const labelEl = tooltip ? (
        <OverlayTrigger placement="top" overlay={<Tooltip>{tooltip}</Tooltip>}>
            <span style={{ borderBottom: "1px dotted currentColor", cursor: "help" }}>{labelText}</span>
        </OverlayTrigger>
    ) : labelText;

    return (
        <div className="derived-stat">
            <p className="derived-stat-label">{labelEl}</p>
            <div className="d-flex align-items-center gap-1">
                {/* The three attack stats share one rank, shown once above them, so they arrive with
                    no onRank and the row is the value alone */}
                {onRank && (
                    <Form.Select
                        size="sm"
                        className="derived-stat-rank"
                        value={rank ?? "untrained"}
                        onChange={(e) => onRank(e.target.value)}
                    >
                        {PROFICIENCY_RANKS.map(r => (<option key={r.id} value={r.id}>{r.label}</option>))}
                    </Form.Select>
                )}
                {!onRank && <span className="derived-stat-rank" />}
                {manual ? (
                    <Form.Control
                        type="number"
                        size="sm"
                        className="derived-stat-input"
                        value={value ?? 0}
                        onChange={(e) => onValue(e.target.value === "" ? "" : Number(e.target.value))}
                    />
                ) : (
                    <span className="derived-stat-value">{formatStat(name, derived)}</span>
                )}
                <OverlayTrigger
                    placement="top"
                    overlay={<Tooltip>{manual ? `Typed in by hand. The build makes it ${formatStat(name, derived)}: click to go back to that.` : "Built from your level, rank and ability. Click to type a value instead."}</Tooltip>}
                >
                    <Button
                        size="sm"
                        variant={manual ? "warning" : "outline-secondary"}
                        className="derived-stat-toggle"
                        onClick={() => onManual(!manual)}
                        aria-label={manual ? `${label ?? name}: use the built value` : `${label ?? name}: type a value`}
                    >
                        {manual ? "✎" : "↻"}
                    </Button>
                </OverlayTrigger>
            </div>
            {/* What the build would say, on a stat that is not listening to it. Held back until the
                builder owns something on this sheet: on one filled in entirely by hand it would be
                a column of untrained noise beside every real number. */}
            {manual && showBuild && Number(value) !== Number(derived) && Number.isFinite(Number(derived)) && (
                <div className="text-muted derived-stat-note">build says {formatStat(name, derived)}</div>
            )}
            {error && (<div className="text-danger">{error}</div>)}
        </div>
    );
}

export default DerivedStatRow;
