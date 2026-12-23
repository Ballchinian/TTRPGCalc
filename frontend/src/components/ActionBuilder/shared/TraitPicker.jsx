import { useMemo, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { useGameDataStore } from "../../../store/gameDataStore";
import FormField from "../../utility/FormField";
import InputField from "../../utility/InputField";
import PlainButton from "../../utility/PlainButton";
import DialogForm from "./DialogForm";
import { customTraitProblem, fieldProblems, traitOptions } from "./traitOptions";

const CUSTOM = { name: "__custom__", fields: [] };
const listStyle = { maxHeight: "200px", overflowY: "auto", border: "1px solid #444", borderRadius: "4px", marginBottom: "8px" };
const matches = (option, term) => option.label.toLowerCase().includes(term) || option.name.includes(term);

const TraitRow = ({ label, active, added, onPick }) => (
    <PlainButton
        className={`d-block w-100 text-start px-2 py-1${active ? " bg-primary text-white" : ""}`}
        style={{ opacity: added ? 0.45 : 1 }} disabled={added} aria-pressed={active} onClick={onPick}
    >
        {label}
    </PlainButton>
);

function TraitList({ options, picked, existing, onPick }) {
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

function TraitPicker({ existing, onConfirm, onCancel, context }) {
    const traitDefs = useGameDataStore(state => state.traitDefs);
    const options = useMemo(() => traitOptions(traitDefs, context), [traitDefs, context]);
    const [picked, setPicked] = useState(null);
    const [values, setValues] = useState({});
    const [errors, setErrors] = useState({});
    const isCustom = picked === CUSTOM;

    const pick = (option) => { setPicked(option); setValues({}); setErrors({}); };
    const confirm = () => {
        const { name, label, fields } = isCustom
            ? { name: (values.custom ?? "").trim().toLowerCase(), label: values.custom?.trim(), fields: [] }
            : picked;
        const customProblem = isCustom && customTraitProblem(name, existing);
        const problems = customProblem ? { custom: customProblem } : fieldProblems(fields, values);
        setErrors(problems);
        if (Object.keys(problems).length === 0) onConfirm({ name, label, ...(fields.length > 0 && { data: values }) });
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
