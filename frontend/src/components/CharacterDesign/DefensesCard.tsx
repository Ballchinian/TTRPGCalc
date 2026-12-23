import { NO_DEX_CAP, type Armour } from "../../utils/proficiency";
import { SAVES } from "../../utils/importedCharacter";
import InputField from "../utility/InputField";
import SelectField from "../utility/SelectField";
import DerivedStatRow from "./DerivedStatRow";
import SheetCard from "./SheetCard";
import StatField from "./StatField";
import type { SheetProps } from "./useCharacterForm";

const DEX_CAPS = [{ value: NO_DEX_CAP, label: "None" }, ...[0, 1, 2, 3, 4, 5].map(value => ({ value, label: `+${value}` }))];
const RESILIENT_RUNES = [{ value: 0, label: "None" }, ...[1, 2, 3].map(value => ({ value, label: `+${value} saves` }))];

const ArmourFields = ({ armour, onChange }: { armour: Armour; onChange: (armour: Armour) => void }) => (
    <div className="d-flex gap-2 mb-2">
        <InputField
            label="Armour bonus" className="stat-field w-50" type="number" size="sm"
            value={armour.bonus} onChange={e => onChange({ ...armour, bonus: Number(e.target.value) })}
        />
        <SelectField
            arrow label="Dex cap" className="stat-field w-50" size="sm" options={DEX_CAPS}
            value={armour.dexCap} onChange={e => onChange({ ...armour, dexCap: Number(e.target.value) })}
        />
    </div>
);

function DefensesCard({ sheet }: SheetProps) {
    const { form, change, builder } = sheet;
    return (
        <SheetCard width="250px" title="Defenses">
            <DerivedStatRow stat="ac" sheet={sheet} />
            <ArmourFields armour={form.armour} onChange={armour => change({ armour })} />
            <StatField stat="health" sheet={sheet} />
            {SAVES.map(stat => <DerivedStatRow key={stat} stat={stat} sheet={sheet} />)}
            <SelectField
                label="Resilient Rune" className="" options={RESILIENT_RUNES}
                value={form.characterStats.resilient ?? 0} onChange={e => builder.setStat("resilient", Number(e.target.value))}
            />
        </SheetCard>
    );
}

export default DefensesCard;
