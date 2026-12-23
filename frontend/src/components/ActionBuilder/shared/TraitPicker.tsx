import { useMemo, useState, type CSSProperties } from "react";
import { Button, Form } from "react-bootstrap";
import { useGameDataStore } from "../../../store/gameDataStore";
import FormField from "../../utility/FormField";
import InputField from "../../utility/InputField";
import PlainButton from "../../utility/PlainButton";
import DialogForm from "./DialogForm";
import { customTraitProblem, fieldProblems, traitOptions, type TraitOption, type TraitValues } from "./traitOptions";
import type { Trait, TraitData } from "../../../../../backend/types/action.ts";
import type { FormErrors } from "./useActionBuilder";
import type { ItemCategory } from "./useSavedActions";

interface TraitRowProps {
    label: string;
    active: boolean;
    added: boolean;
    onPick: () => void;
}

interface TraitListProps {
    options: TraitOption[];
    picked: TraitOption | null;
    existing: Trait[];
    onPick: (option: TraitOption) => void;
}

interface TraitPickerProps {
    existing: Trait[];
    onConfirm: (trait: Trait) => void;
    onCancel: () => void;
    context: ItemCategory;
}

const CUSTOM: TraitOption = { name: "__custom__", label: "", fields: [] };
const listStyle: CSSProperties = { maxHeight: "200px", overflowY: "auto", border: "1px solid #444", borderRadius: "4px", marginBottom: "8px" };
const matches = (option: TraitOption, term: string) => option.label.toLowerCase().includes(term) || option.name.includes(term);

const TraitRow = ({ label, active, added, onPick }: TraitRowProps) => (
    <PlainButton
        className={`d-block w-100 text-start px-2 py-1${active ? " bg-primary text-white" : ""}`}
        style={{ opacity: added ? 0.45 : 1 }} disabled={added} aria-pressed={active} onClick={onPick}
    >
        {label}
    </PlainButton>
);

function TraitList({ options, picked, existing, onPick }: TraitListProps) {
    const [search, setSearch] = useState("");
    const shown = options.filter(o => matches(o, search.trim().toLowerCase()));
    return (
        <>
            <Form.Group className="mb-2" controlId="trait-search">
                <Form.Label>Trait</Form.Label>
                <Form.Control type="search" autoFocus placeholder="Search traits..." value={search} onChange={e => setSearch(e.target.value)} />
            </Form.Group>
            <div style={listStyle}>
                {shown.length === 0 && <div className="text-body-secondary small p-2">No traits match that search.</div>}
                {shown.map(o => (
                    <TraitRow
                        key={o.name} label={o.label} active={o.name === picked?.name}
                        added={existing.some(t => t.name === o.name)} onPick={() => onPick(o)}
                    />
                ))}
            </div>
        </>
    );
}

function TraitPicker({ existing, onConfirm, onCancel, context }: TraitPickerProps) {
    const traitDefs = useGameDataStore(state => state.traitDefs);
    const options = useMemo(() => traitOptions(traitDefs, context), [traitDefs, context]);
    const [picked, setPicked] = useState<TraitOption | null>(null);
    const [values, setValues] = useState<TraitValues>({});
    const [errors, setErrors] = useState<FormErrors>({});
    const isCustom = picked === CUSTOM;

    const pick = (option: TraitOption) => { setPicked(option); setValues({}); setErrors({}); };
    const confirm = () => {
        if (!picked) return;
        const custom = String(values.custom ?? "").trim();
        const { name, label, fields } = isCustom ? { name: custom.toLowerCase(), label: custom, fields: [] } : picked;
        const customProblem = isCustom && customTraitProblem(name, existing);
        const problems = customProblem ? { custom: customProblem } : fieldProblems(fields, values);
        setErrors(problems);
        if (Object.keys(problems).length === 0) onConfirm({ name, label, ...(fields.length > 0 && { data: values as TraitData }) });
    };

    return (
        <DialogForm onConfirm={confirm} onCancel={onCancel} disabled={!picked}>
            <TraitList options={options} picked={picked} existing={existing} onPick={pick} />
            <Button variant={isCustom ? "primary" : "outline-secondary"} size="sm" className="mb-2" onClick={() => pick(CUSTOM)}>
                Custom trait...
            </Button>
            {isCustom && (
                <InputField
                    label="Custom trait name" className="mb-2" type="text" placeholder="e.g. tengu" error={errors.custom}
                    value={values.custom ?? ""} onChange={e => { setValues({ custom: e.target.value }); setErrors({}); }}
                />
            )}
            {picked?.fields.map(field => (
                <FormField
                    key={field.key} field={field} value={values[field.key]} error={errors[field.key]}
                    onChange={v => setValues(all => ({ ...all, [field.key]: v }))}
                />
            ))}
        </DialogForm>
    );
}

export default TraitPicker;
