import type { ChangeEvent } from "react";
import { Col, Row } from "react-bootstrap";
import { WEAPON_GROUPS } from "../../../data/weaponGroups";
import { useGameDataStore } from "../../../store/gameDataStore";
import { capitalise } from "../../../utils/capitalise";
import InputField from "../../utility/InputField";
import SelectField from "../../utility/SelectField";
import TraitEditor from "../shared/TraitEditor";
import type { Trait } from "../../../../../backend/types/action.ts";
import type { FormErrors } from "../shared/useActionBuilder";
import type { WeaponDraft } from "./weaponData";

interface WeaponFormProps {
    form: WeaponDraft;
    change: (patch: Partial<WeaponDraft>) => void;
    errors: FormErrors;
}

const numbered = (labels: string[]) => labels.map((label, value) => ({ value, label }));
const POTENCY_RUNES = numbered(["None", "+1 to hit", "+2 to hit", "+3 to hit"]);
const STRIKING_RUNES = numbered(["None", "Striking (+1 die)", "Greater (+2 dice)", "Major (+3 dice)"]);
const GROUPS = [{ value: "", label: "-- None --" }, ...WEAPON_GROUPS.map(g => ({ value: g, label: capitalise(g) }))];

const lockReason = ({ name }: Trait) => name === "attack" && "The Attack trait is inherent to all weapons and cannot be removed.";

function WeaponForm({ form, change, errors }: WeaponFormProps) {
    const damageTypes = useGameDataStore(state => state.damageTypes);
    const set = (key: "dice" | "damageType" | "group" | "potency" | "striking") =>
        (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => change({ [key]: e.target.value });
    return (
        <>
            <InputField
                label="Damage Die (XdY + c)" type="text" name="dmgDieNumbers" placeholder="e.g. 2d6"
                value={form.dice} onChange={set("dice")} error={errors.dmgDieNumbers}
            />
            <SelectField
                label="Damage Type" name="damageType" placeholder="Select damage type..." options={damageTypes}
                value={form.damageType} onChange={set("damageType")} error={errors.damageType}
            />
            <SelectField label="Weapon Group" name="group" options={GROUPS} value={form.group} onChange={set("group")} />
            <Row>
                <SelectField as={Col} label="Potency Rune" name="potency" options={POTENCY_RUNES} value={form.potency} onChange={set("potency")} />
                <SelectField as={Col} label="Striking Rune" name="striking" options={STRIKING_RUNES} value={form.striking} onChange={set("striking")} />
            </Row>
            <TraitEditor traits={form.traits} onChange={traits => change({ traits })} lockReason={lockReason} context="weapon" />
        </>
    );
}

export default WeaponForm;
