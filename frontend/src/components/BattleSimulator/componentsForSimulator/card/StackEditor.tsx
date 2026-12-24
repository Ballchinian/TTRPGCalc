import type { CSSProperties } from "react";
import { Button } from "react-bootstrap";
import { effectLabel } from "../../../../data/effectNames";
import { useGameDataStore } from "../../../../store/gameDataStore";
import DurationPicker from "./DurationPicker";
import { MAX_STACK, type StackEdit, type StackForm } from "./useStackEdit";
import type { Counteract } from "./useCounteract";

interface LevelFieldProps {
    stackEdit: StackEdit;
    form: StackForm;
}

interface DamageTypeFieldProps {
    value: string;
    onChange: (type: string) => void;
}

const levelLabelStyle: CSSProperties = { marginBottom: "4px", color: "white", fontSize: "13px" };
const labelStyle: CSSProperties = { fontSize: "12px", color: "#ccc", marginBottom: "4px" };

const LevelField = ({ stackEdit: { patch, confirm, close }, form }: LevelFieldProps) => (
    <>
        <div style={levelLabelStyle}>{effectLabel(form.effect.slug)}: {form.isPersistent ? "Amount" : "Level"} (0 = delete)</div>
        <div className="d-flex gap-1 align-items-center mb-2">
            <input
                type="number" value={form.inputValue} min={0} max={MAX_STACK} autoFocus
                aria-label={`${effectLabel(form.effect.slug)} ${form.isPersistent ? "amount" : "level"}`}
                onChange={e => patch({ inputValue: e.target.value })}
                onKeyDown={e => { if (e.key === "Enter") confirm(); if (e.key === "Escape") close(); }}
                className="small-field" style={{ width: "55px" }}
            />
            <Button size="sm" variant="success" aria-label="Save" onClick={confirm}>✓</Button>
            <Button size="sm" variant="secondary" aria-label="Cancel" onClick={close}>✕</Button>
        </div>
    </>
);

function DamageTypeField({ value, onChange }: DamageTypeFieldProps) {
    const damageTypes = useGameDataStore(state => state.damageTypes);
    return (
        <>
            <div style={labelStyle}>Damage Type:</div>
            <select aria-label="Damage type" value={value} onChange={e => onChange(e.target.value)} className="small-field w-100 mb-1">
                {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
            </select>
        </>
    );
}

function StackEditor({ stackEdit, form, counteract }: LevelFieldProps & { counteract: Counteract }) {
    const { patch, close } = stackEdit;
    return (
        <div className="mt-2" data-card-form>
            <LevelField stackEdit={stackEdit} form={form} />
            {form.isPersistent && <DamageTypeField value={form.damageType} onChange={damageType => patch({ damageType })} />}
            {counteract.actor && !form.isPersistent && (
                <Button
                    size="sm" variant="outline-primary" className="w-100 mb-2"
                    title={`${counteract.actor.name} rolls a counteract check against this effect`}
                    onClick={() => { counteract.open(form.effect); close(); }}
                >
                    Counteract
                </Button>
            )}
            <div style={labelStyle}>Duration:</div>
            <DurationPicker
                durationType={form.durationType} remaining={form.remaining}
                onDurationType={durationType => patch({ durationType })} onRemaining={remaining => patch({ remaining })}
            />
        </div>
    );
}

export default StackEditor;
