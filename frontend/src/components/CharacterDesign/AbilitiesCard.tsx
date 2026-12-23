import { ABILITIES, ABILITY_LABELS } from "../../utils/proficiency";
import Hint from "../utility/Hint";
import InputField from "../utility/InputField";
import SheetCard from "./SheetCard";
import { ABILITY_TOOLTIP } from "./statText";
import type { SheetProps } from "./useCharacterForm";

const AbilitiesCard = ({ sheet: { form, builder, errors } }: SheetProps) => (
    <SheetCard width="200px" title={<Hint text={ABILITY_TOOLTIP}>Abilities</Hint>}>
        <div className="ability-grid">
            {ABILITIES.map(ability => (
                <InputField
                    key={ability} label={ABILITY_LABELS[ability]} className="stat-field" type="number" size="sm"
                    value={form.characterStats[ability] ?? 0} error={errors[ability]}
                    onChange={e => builder.setStat(ability, Number(e.target.value))}
                />
            ))}
        </div>
    </SheetCard>
);

export default AbilitiesCard;
