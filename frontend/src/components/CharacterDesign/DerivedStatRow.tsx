import { Button, Form } from "react-bootstrap";
import { ABILITY_LABELS, DERIVED_STATS, type Ability, type DerivedStatName } from "../../utils/proficiency";
import Tip from "../utility/Tip";
import { statValue } from "./builtStats";
import HintLabel from "./HintLabel";
import RankSelect from "./RankSelect";
import { STAT_LABELS, STAT_TOOLTIPS } from "./statText";
import type { SheetProps } from "./useCharacterForm";

interface StatLabelProps {
    stat: DerivedStatName;
    name: string;
    dcAbility: Ability;
}

interface ManualToggleProps {
    name: string;
    manual: boolean;
    builtText: string;
    onToggle: () => void;
}

interface DerivedStatRowProps extends SheetProps {
    stat: DerivedStatName;
    label?: string;
    hasRank?: boolean;
}

function formatStat(stat: DerivedStatName, value: number) {
    if (!Number.isFinite(value)) return "-";
    return value >= 0 && !DERIVED_STATS[stat].base ? `+${value}` : String(value);
}

function StatLabel({ stat, name, dcAbility }: StatLabelProps) {
    const ability = DERIVED_STATS[stat].ability ?? dcAbility;
    const text = <>{name}{ability && <span className="text-muted"> ({ABILITY_LABELS[ability]})</span>}</>;
    return (
        <div className="derived-stat-label">
            {STAT_TOOLTIPS[stat] ? <HintLabel tooltip={STAT_TOOLTIPS[stat]}>{text}</HintLabel> : text}
        </div>
    );
}

function ManualToggle({ name, manual, builtText, onToggle }: ManualToggleProps) {
    const tip = manual
        ? `Typed in by hand. The build makes it ${builtText}: click to go back to that.`
        : "Built from your level, rank and ability. Click to type a value instead.";
    return (
        <Tip text={tip}>
            <Button
                size="sm" variant={manual ? "warning" : "outline-secondary"} className="derived-stat-toggle" onClick={onToggle}
                aria-label={`${name}: ${manual ? "use the built value" : "type a value"}`}
            >
                {manual ? "✎" : "↻"}
            </Button>
        </Tip>
    );
}

function DerivedStatRow({ stat, label = STAT_LABELS[stat], hasRank = true, sheet: { form, builder, errors } }: DerivedStatRowProps) {
    const { prof: rankKey, label: defaultLabel } = DERIVED_STATS[stat];
    const name = label ?? defaultLabel ?? stat;
    const value = statValue(form.characterStats, stat);
    const built = builder.built[stat];
    const builtText = formatStat(stat, built);
    const manual = !form.derivedStats.includes(stat);
    const disagrees = manual && form.derivedStats.length > 0 && Number.isFinite(built) && Number(value) !== built;

    return (
        <div className="derived-stat">
            <StatLabel stat={stat} name={name} dcAbility={form.dcAbility} />
            <div className="d-flex align-items-center gap-1">
                {hasRank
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
