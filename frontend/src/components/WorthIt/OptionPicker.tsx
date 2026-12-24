import { Form } from "react-bootstrap";
import SelectField from "../utility/SelectField";
import type { ChosenAction } from "../../../../backend/modules/worth/outcomes.ts";
import type { PickedOption } from "../../store/worthStore";
import type { Named } from "./worthWords";

interface Targeting {
    legend: string;
    most: number;
    creatures: Named[];
}

export interface PickerDetails {
    description?: string;
    castLevels: { value: number; label: string }[];
    targeting: Targeting | null;
}

interface ActionSelectProps {
    id: string;
    actions: ChosenAction[];
    value: ChosenAction | null;
    onChange: (action: ChosenAction | null) => void;
    emptyLabel: string;
}

interface TargetPickerProps extends Targeting {
    name: string;
    option: PickedOption;
    onChange: (targetIds: string[]) => void;
}

interface OptionPickerProps {
    label: string;
    name: string;
    option: PickedOption | null;
    actions: ChosenAction[];
    details: PickerDetails | null;
    onPick: (action: ChosenAction | null) => void;
    onChange: (option: PickedOption) => void;
}

const GROUPS: [type: string, label: string][] = [["spell", "Spells"], ["weapon", "Weapons"], ["global_action", "Other actions"]];

const keyOf = (action: ChosenAction | null) => (action ? `${action.type}:${action.name}` : "");

export function ActionSelect({ id, actions, value, onChange, emptyLabel }: ActionSelectProps) {
    return (
        <Form.Select id={id} value={keyOf(value)} onChange={e => onChange(actions.find(a => keyOf(a) === e.target.value) ?? null)}>
            <option value="">{emptyLabel}</option>
            {GROUPS.map(([type, label]) => {
                const inGroup = actions.filter(a => a.type === type);
                return inGroup.length > 0 && (
                    <optgroup key={type} label={label}>
                        {inGroup.map(a => <option key={keyOf(a)} value={keyOf(a)}>{a.name}</option>)}
                    </optgroup>
                );
            })}
        </Form.Select>
    );
}

function TargetPicker({ name, option, legend, most, creatures, onChange }: TargetPickerProps) {
    const many = most > 1;
    const full = many && option.targetIds.length >= most;
    const toggle = (id: string) => {
        if (!many) return onChange([id]);
        const chosen = option.targetIds.includes(id);
        return onChange(chosen ? option.targetIds.filter(t => t !== id) : [...option.targetIds, id]);
    };
    return (
        <fieldset className="mt-2">
            <legend className="fs-6 mb-1">{legend}</legend>
            {creatures.map(c => (
                <Form.Check
                    key={c.id} id={`${name}-target-${c.id}`} name={`${name}-target`} inline
                    type={many ? "checkbox" : "radio"} label={c.name}
                    checked={option.targetIds.includes(c.id)} disabled={full && !option.targetIds.includes(c.id)} onChange={() => toggle(c.id)}
                />
            ))}
        </fieldset>
    );
}

function OptionPicker({ label, name, option, actions, details, onPick, onChange }: OptionPickerProps) {
    return (
        <div className="border border-secondary rounded p-3 h-100">
            <Form.Label htmlFor={`${name}-action`} className="fw-semibold">{label}</Form.Label>
            <ActionSelect id={`${name}-action`} actions={actions} value={option} emptyLabel="Choose an action" onChange={onPick} />
            {details?.description && <p className="small mt-2 mb-0">{details.description}</p>}
            {option && details && details.castLevels.length > 1 && (
                <SelectField
                    arrow label="Cast at" className="mt-2" options={details.castLevels}
                    value={option.castRank ?? ""} onChange={e => onChange({ ...option, castRank: Number(e.target.value) })}
                />
            )}
            {option && details?.targeting && (
                <TargetPicker {...details.targeting} name={name} option={option} onChange={targetIds => onChange({ ...option, targetIds })} />
            )}
        </div>
    );
}

export default OptionPicker;
