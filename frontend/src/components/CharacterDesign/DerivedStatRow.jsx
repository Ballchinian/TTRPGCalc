import { Button, Form, Tooltip } from "react-bootstrap";
import { ABILITY_LABELS, DERIVED_STATS } from "../../utils/proficiency";
import Tip from "../utility/Tip";
import { statValue } from "./builtStats";
import HintLabel from "./HintLabel";
import RankSelect from "./RankSelect";
import { STAT_LABELS, STAT_TOOLTIPS } from "./statText";

function formatStat(stat, value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "-";
    return number >= 0 && !DERIVED_STATS[stat]?.base ? `+${number}` : String(number);
}

function StatLabel({ stat, name, dcAbility }) {
    const ability = DERIVED_STATS[stat]?.ability ?? dcAbility;
    const text = <>{name}{ability && <span className="text-muted"> ({ABILITY_LABELS[ability]})</span>}</>;
    return (
        <div className="derived-stat-label">
            {STAT_TOOLTIPS[stat] ? <HintLabel tooltip={STAT_TOOLTIPS[stat]}>{text}</HintLabel> : text}
        </div>
    );
}

function ManualToggle({ name, manual, builtText, onToggle }) {
    const tip = manual
        ? `Typed in by hand. The build makes it ${builtText}: click to go back to that.`
        : "Built from your level, rank and ability. Click to type a value instead.";
    return (
        <Tip overlay={<Tooltip>{tip}</Tooltip>}>
            <Button
                size="sm" variant={manual ? "warning" : "outline-secondary"} className="derived-stat-toggle" onClick={onToggle}
                aria-label={`${name}: ${manual ? "use the built value" : "type a value"}`}
            >
                {manual ? "✎" : "↻"}
            </Button>
        </Tip>
    );
}

function DerivedStatRow({ stat, label = STAT_LABELS[stat], hasRank = true, sheet: { form, builder, errors } }) {
    const { prof: rankKey, label: defaultLabel } = DERIVED_STATS[stat] ?? {};
    const name = label ?? defaultLabel ?? stat;
    const value = statValue(form.characterStats, stat);
    const built = builder.built[stat];
    const builtText = formatStat(stat, built);
    const manual = !form.derivedStats.includes(stat);
    const disagrees = manual && form.derivedStats.length > 0 && Number.isFinite(Number(built)) && Number(value) !== Number(built);

    return (
        <div className="derived-stat">
            <StatLabel stat={stat} name={name} dcAbility={form.dcAbility} />
            <div className="d-flex align-items-center gap-1">
                {hasRank && rankKey
                    ? <RankSelect className="derived-stat-rank" aria-label={`${name} rank`} rank={form.proficiencies[rankKey]} onRank={r => builder.setRank(rankKey, r)} />
                    : <span className="derived-stat-rank" />}
                {manual ? (
                    <Form.Control
                        type="number" size="sm" className="derived-stat-input" aria-label={name} value={value ?? 0}
                        onChange={e => builder.setStat(stat, e.target.value === "" ? "" : Number(e.target.value))}
                    />
                ) : <span className="derived-stat-value">{builtText}</span>}
                <ManualToggle name={name} manual={manual} builtText={builtText} onToggle={() => builder.setManual(stat, !manual)} />
            </div>
            {disagrees && <div className="text-muted derived-stat-note">build says {builtText}</div>}
            {errors[stat] && <div className="text-danger">{errors[stat]}</div>}
        </div>
    );
}

export default DerivedStatRow;
