import { Card, CardBody } from "react-bootstrap";
import { ABILITIES, ABILITY_LABELS } from "../../utils/proficiency";
import SelectField from "../utility/SelectField";
import DerivedStatRow from "./DerivedStatRow";
import HintLabel from "./HintLabel";
import RankSelect from "./RankSelect";
import StatField from "./StatField";
import { WEAPON_PROFICIENCY_TOOLTIP } from "./statText";

const DC_ABILITIES = ABILITIES.map(value => ({ value, label: ABILITY_LABELS[value] }));

function StatsCard({ sheet }) {
    const { form, change, builder } = sheet;
    return (
        <Card style={{ width: "250px" }}>
            <CardBody>
                <h3 className="text-center">Stats</h3>
                <div className="derived-stat">
                    <div className="derived-stat-label"><HintLabel tooltip={WEAPON_PROFICIENCY_TOOLTIP}>Weapon proficiency</HintLabel></div>
                    <RankSelect aria-label="Weapon proficiency" rank={form.proficiencies.attack} onRank={r => builder.setRank("attack", r)} />
                </div>
                {["strHit", "dexHit", "intHit"].map(stat => <DerivedStatRow key={stat} stat={stat} hasRank={false} sheet={sheet} />)}
                <SelectField
                    arrow label="DC ability" className="stat-field derived-stat" size="sm" options={DC_ABILITIES}
                    value={form.dcAbility} onChange={e => change({ dcAbility: e.target.value })}
                />
                <DerivedStatRow stat="dc" sheet={sheet} />
                <StatField stat="speed" sheet={sheet} />
            </CardBody>
        </Card>
    );
}

export default StatsCard;
