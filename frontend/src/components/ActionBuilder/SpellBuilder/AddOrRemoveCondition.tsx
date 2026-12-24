import { useState } from "react";
import { Form } from "react-bootstrap";
import { DURATION_DEFS, type DurationType } from "../../../data/durationDefs";
import { effectLabel } from "../../../data/effectNames";
import { useGameDataStore } from "../../../store/gameDataStore";
import InputField from "../../utility/InputField";
import PillButton from "../../utility/PillButton";
import SelectField from "../../utility/SelectField";
import Tip from "../../utility/Tip";
import DialogForm from "../shared/DialogForm";
import type { ConditionEffect } from "../../../../../backend/types/action.ts";
import type { EffectModule } from "../../../../../backend/types/effect.ts";

interface ChosenDuration {
    type: DurationType;
    remaining: number;
}

interface DurationFieldsProps {
    duration: ChosenDuration;
    onChange: (duration: ChosenDuration) => void;
}

interface AddOrRemoveConditionProps {
    onConfirm: (change: ConditionEffect) => void;
    onCancel: () => void;
    isAdding?: boolean;
}

const atLeastOne = (text: string) => Math.max(1, parseInt(text, 10) || 1);

const DurationFields = ({ duration: { type, remaining }, onChange }: DurationFieldsProps) => (
    <fieldset className="mb-2">
        <legend className="fs-6">Duration</legend>
        <div className="d-flex gap-1 flex-wrap">
            {DURATION_DEFS.map(def => (
                <Tip key={def.type} popperConfig={{ strategy: "fixed" }} text={def.desc}>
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

function AddOrRemoveCondition({ onConfirm, onCancel, isAdding }: AddOrRemoveConditionProps) {
    const effects = useGameDataStore(state => state.globalEffects);
    const [effect, setEffect] = useState<EffectModule | null>(null);
    const [adjustBy, setAdjustBy] = useState(1);
    const [duration, setDuration] = useState<ChosenDuration | null>(null);
    const [error, setError] = useState<string | null>(null);
    const highest = typeof effect?.maxLevel === "number" ? effect.maxLevel : Infinity;

    const pick = (name: string) => {
        const picked = effects.find(e => e.name === name);
        if (!picked) return;
        setEffect(picked);
        setAdjustBy(1);
        setDuration({ type: picked.defaultDuration?.type ?? "manual", remaining: picked.defaultDuration?.remaining ?? 1 });
        setError(null);
    };
    const confirm = () => {
        if (!effect || !duration) { setError("Select an effect"); return; }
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
                options={effects.map(e => ({ value: e.name, label: effectLabel(e.name) }))} value={effect?.name ?? ""} onChange={e => pick(e.target.value)} error={error}
            />
            {effect && effect.maxLevel !== 1 && (
                <InputField
                    label="Adjust By" className="mb-2" type="number" min={1} max={highest} value={adjustBy}
                    onChange={e => setAdjustBy(Math.min(highest, atLeastOne(e.target.value)))}
                />
            )}
            {isAdding && duration && <DurationFields duration={duration} onChange={setDuration} />}
        </DialogForm>
    );
}

export default AddOrRemoveCondition;
