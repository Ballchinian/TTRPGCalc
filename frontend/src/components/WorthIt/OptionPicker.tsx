import { Form } from "react-bootstrap";
import { rankLabel } from "../../data/spellRanks";
import SelectField from "../utility/SelectField";
import { catchesMany, moduleOf, newOption, ranksFor, type Game } from "./worthRequest";
import type { ChosenAction } from "../../../../backend/modules/worth/outcomes.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { PickedOption } from "../../store/worthStore";

interface ActionSelectProps {
    id: string;
    actions: ChosenAction[];
    value: ChosenAction | null;
    onChange: (action: ChosenAction | null) => void;
    emptyLabel: string;
}

interface TargetPickerProps {
    name: string;
    option: PickedOption;
    many: boolean;
    creatures: Combatant[];
    onChange: (targetIds: string[]) => void;
}

interface OptionPickerProps {
    label: string;
    name: string;
    option: PickedOption | null;
    actions: ChosenAction[];
    game: Game;
    heroes: Combatant[];
    foes: Combatant[];
    level: number;
    onChange: (option: PickedOption | null) => void;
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

function TargetPicker({ name, option, many, creatures, onChange }: TargetPickerProps) {
    const toggle = (id: string) => {
        if (!many) return onChange([id]);
        const chosen = option.targetIds.includes(id);
        return onChange(chosen ? option.targetIds.filter(t => t !== id) : [...option.targetIds, id]);
    };
    return (
        <fieldset className="mt-2">
            <legend className="fs-6 mb-1">{many ? "Who it hits" : "Target"}</legend>
            {creatures.map(c => (
                <Form.Check
                    key={c.id} id={`${name}-target-${c.id}`} name={`${name}-target`} inline
                    type={many ? "checkbox" : "radio"} label={c.name}
                    checked={option.targetIds.includes(c.id)} onChange={() => toggle(c.id)}
                />
            ))}
        </fieldset>
    );
}

function OptionPicker({ label, name, option, actions, game, heroes, foes, level, onChange }: OptionPickerProps) {
    const module = moduleOf(option, game);
    const ranks = ranksFor(option, module);
    return (
        <div className="border border-secondary rounded p-3 h-100">
            <Form.Label htmlFor={`${name}-action`} className="fw-semibold">{label}</Form.Label>
            <ActionSelect
                id={`${name}-action`} actions={actions} value={option} emptyLabel="Choose an action"
                onChange={action => onChange(action && newOption(action, game, foes, level))}
            />
            {module?.description && <p className="small mt-2 mb-0">{module.description}</p>}
            {option && ranks.length > 1 && (
                <SelectField
                    arrow label="Cast at" className="mt-2" options={ranks.map(rank => ({ value: rank, label: `${rankLabel(rank)} rank` }))}
                    value={option.castRank ?? ""} onChange={e => onChange({ ...option, castRank: Number(e.target.value) })}
                />
            )}
            {option && module && module.targetType !== "self" && (
                <TargetPicker
                    name={name} option={option} many={catchesMany(option, module)} creatures={[...foes, ...heroes]}
                    onChange={targetIds => onChange({ ...option, targetIds })}
                />
            )}
        </div>
    );
}

export default OptionPicker;
