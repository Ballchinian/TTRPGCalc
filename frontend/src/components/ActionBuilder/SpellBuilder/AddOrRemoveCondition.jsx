import { useState } from "react";
import { Form, Tooltip } from "react-bootstrap";
import { DURATION_DEFS } from "../../../data/durationDefs";
import { useGameDataStore } from "../../../store/gameDataStore";
import InputField from "../../utility/InputField";
import PillButton from "../../utility/PillButton";
import SelectField from "../../utility/SelectField";
import Tip from "../../utility/Tip";
import DialogForm from "../shared/DialogForm";

const atLeastOne = (text) => Math.max(1, parseInt(text, 10) || 1);

const DurationFields = ({ duration: { type, remaining }, onChange }) => (
    <fieldset className="mb-2">
        <legend className="fs-6">Duration</legend>
        <div className="d-flex gap-1 flex-wrap">
            {DURATION_DEFS.map(def => (
                <Tip key={def.type} popperConfig={{ strategy: "fixed" }} overlay={<Tooltip id={`tt-dur-${def.type}`}>{def.desc}</Tooltip>}>
                    <PillButton selected={type === def.type} onSelect={() => onChange({ type: def.type, remaining })}>{def.label}</PillButton>
                </Tip>
            ))}
        </div>
        {type === "rounds" && (
            <Form.Control
                type="number" className="mt-1" placeholder="Rounds remaining" aria-label="Rounds remaining"
                value={remaining} onChange={e => onChange({ type, remaining: atLeastOne(e.target.value) })}
            />
        )}
    </fieldset>
);

function AddOrRemoveCondition({ onConfirm, onCancel, isAdding }) {
    const effects = useGameDataStore(state => state.globalEffects);
    const [effect, setEffect] = useState(null);
    const [adjustBy, setAdjustBy] = useState(1);
    const [duration, setDuration] = useState(null);
    const [error, setError] = useState(null);

    const pick = (name) => {
        const picked = effects.find(e => e.name === name);
        setEffect(picked);
        setAdjustBy(1);
        setDuration({ type: picked.defaultDuration?.type ?? "manual", remaining: picked.defaultDuration?.remaining ?? 1 });
        setError(null);
    };
    const confirm = () => {
        if (!effect) { setError("Select an effect"); return; }
        const { type, remaining } = duration;
        const change = { condition: effect.name, adjustBy };
        onConfirm(isAdding
            ? { type: "addCondition", ...change, duration: type === "rounds" ? { type, remaining } : { type } }
            : { type: "removeCondition", ...change });
    };

    return (
        <DialogForm onConfirm={confirm} onCancel={onCancel}>
            <SelectField
                label={isAdding ? "Effect to Add" : "Effect to Remove"} className="mb-2" placeholder="Select effect..."
                options={effects.map(e => e.name)} value={effect?.name ?? ""} onChange={e => pick(e.target.value)} error={error}
            />
            {effect && effect.maxLevel !== 1 && (
                <InputField
                    label="Adjust By" className="mb-2" type="number" min={1} max={effect.maxLevel || undefined} value={adjustBy}
                    onChange={e => setAdjustBy(Math.min(effect.maxLevel || Infinity, atLeastOne(e.target.value)))}
                />
            )}
            {isAdding && effect && <DurationFields duration={duration} onChange={setDuration} />}
        </DialogForm>
    );
}

export default AddOrRemoveCondition;
