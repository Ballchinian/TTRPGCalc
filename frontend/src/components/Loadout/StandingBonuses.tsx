import { useState } from "react";
import { Form } from "react-bootstrap";
import InputField from "../utility/InputField";
import SelectField from "../utility/SelectField";
import type { useArsenal, BonusValues } from "./useArsenal";

type StandingBonusesProps = Pick<ReturnType<typeof useArsenal>, "arsenal" | "save">;

interface BonusTarget {
    label: string;
    read: (arsenal: StandingBonusesProps["arsenal"]) => BonusValues | undefined;
    write: (arsenal: StandingBonusesProps["arsenal"], values: BonusValues) => Partial<StandingBonusesProps["arsenal"]>;
}

const BONUS_TYPES = { circumstance: "Circumstance", item: "Item", status: "Status" };

const offence = (label: string, stat: "weapon" | "dc"): BonusTarget => ({
    label,
    read: ({ offensiveBonuses }) => offensiveBonuses[stat]?.attack,
    write: ({ offensiveBonuses }, values) =>
        ({ offensiveBonuses: { ...offensiveBonuses, [stat]: { ...offensiveBonuses[stat], attack: values } } }),
});
const defence = (label: string, stat: string): BonusTarget => ({
    label,
    read: ({ defensiveBonuses }) => defensiveBonuses[stat],
    write: ({ defensiveBonuses }, values) => ({ defensiveBonuses: { ...defensiveBonuses, [stat]: values } }),
});

const TARGETS: BonusTarget[] = [
    offence("Weapon attack rolls", "weapon"),
    offence("Spell and class DC", "dc"),
    defence("AC", "ac"),
    defence("Fortitude saves", "fortitude"),
    defence("Reflex saves", "reflex"),
    defence("Will saves", "will"),
];

const describe = (values: BonusValues = {}) => Object.entries(BONUS_TYPES)
    .filter(([type]) => values[type])
    .map(([type, label]) => `${(values[type] ?? 0) > 0 ? "+" : ""}${values[type]} ${label.toLowerCase()}`)
    .join(", ");

function StandingBonuses({ arsenal, save }: StandingBonusesProps) {
    const [index, setIndex] = useState(0);
    const target = TARGETS[index];
    const inUse = TARGETS.flatMap(t => {
        const values = describe(t.read(arsenal));
        return values ? [`${t.label}: ${values}`] : [];
    });
    if (!target) return null;
    const values = target.read(arsenal) ?? {};

    return (
        <details className="border-top border-secondary pt-3">
            <summary>Standing bonuses</summary>
            <p className="small mt-2">Only for bonuses that are not on the sheet already, such as an ally's spell that lasts the whole fight.</p>
            {inUse.length > 0 && <ul className="small ps-3">{inUse.map(line => <li key={line}>{line}</li>)}</ul>}
            <SelectField
                arrow label="Bonus to" className="mb-2" options={TARGETS.map(({ label }, i) => ({ value: i, label }))}
                value={index} onChange={e => setIndex(Number(e.target.value))}
            />
            <Form.Group className="row g-2">
                {Object.entries(BONUS_TYPES).map(([type, label]) => (
                    <InputField
                        key={type} label={label} className="col-4" type="number" value={values[type] ?? 0}
                        onChange={e => save(target.write(arsenal, { ...values, [type]: Number(e.target.value) }))}
                    />
                ))}
            </Form.Group>
        </details>
    );
}

export default StandingBonuses;
