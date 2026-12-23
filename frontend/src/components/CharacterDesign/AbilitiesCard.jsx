import { Card, CardBody, Tooltip } from "react-bootstrap";
import { ABILITIES, ABILITY_LABELS } from "../../utils/proficiency";
import Hint from "../utility/Hint";
import InputField from "../utility/InputField";
import { ABILITY_TOOLTIP } from "./statText";

const AbilitiesCard = ({ sheet: { form, builder, errors } }) => (
    <Card style={{ width: "200px" }}>
        <CardBody>
            <h3 className="text-center"><Hint overlay={<Tooltip>{ABILITY_TOOLTIP}</Tooltip>}>Abilities</Hint></h3>
            <div className="ability-grid">
                {ABILITIES.map(ability => (
                    <InputField
                        key={ability} label={ABILITY_LABELS[ability]} className="stat-field" type="number" size="sm"
                        value={form.characterStats[ability] ?? 0} error={errors[ability]}
                        onChange={e => builder.setStat(ability, Number(e.target.value))}
                    />
                ))}
            </div>
        </CardBody>
    </Card>
);

export default AbilitiesCard;
