import { ABILITIES, ABILITY_LABELS, type Ability } from "../../utils/proficiency";
import SelectField from "../utility/SelectField";
import DerivedStatRow from "./DerivedStatRow";
import HintLabel from "./HintLabel";
import RankSelect from "./RankSelect";
import SheetCard from "./SheetCard";
import StatField from "./StatField";
import { WEAPON_PROFICIENCY_TOOLTIP } from "./statText";
import type { SheetProps } from "./useCharacterForm";

const ATTACKS = ["strHit", "dexHit", "intHit"] as const;
const DC_ABILITIES = ABILITIES.map(value => ({ value, label: ABILITY_LABELS[value] }));

function StatsCard({ sheet }: SheetProps) {
    const { form, change, builder } = sheet;
    return (
        <SheetCard width="250px" title="Stats">
            <div className="derived-stat">
                <div className="derived-stat-label"><HintLabel tooltip={WEAPON_PROFICIENCY_TOOLTIP}>Weapon proficiency</HintLabel></div>
                <RankSelect aria-label="Weapon proficiency" rank={form.proficiencies.attack} onRank={r => builder.setRank("attack", r)} />
            </div>
            {ATTACKS.map(stat => <DerivedStatRow key={stat} stat={stat} hasRank={false} sheet={sheet} />)}
            <SelectField
                arrow label="DC ability" className="stat-field derived-stat" size="sm" options={DC_ABILITIES}
                value={form.dcAbility} onChange={e => change({ dcAbility: e.target.value as Ability })}
            />
            <DerivedStatRow stat="dc" sheet={sheet} />
            <StatField stat="speed" sheet={sheet} />
        </SheetCard>
    );
}

export default StatsCard;
