import { Button } from "react-bootstrap";
import { useGameDataStore } from "../../../../store/gameDataStore";
import DurationPicker from "./DurationPicker";
import { fullWidthFieldStyle, numberInputStyle } from "./fieldStyles";
import { MAX_STACK } from "./useStackEdit";

const levelLabelStyle = { marginBottom: "4px", color: "white", fontSize: "13px" };
const labelStyle = { fontSize: "12px", color: "#ccc", marginBottom: "4px" };

const LevelField = ({ form: { form, patch, confirm, close } }) => (
    <>
        <div style={levelLabelStyle}>{form.effect.slug}: {form.isPersistent ? "Amount" : "Level"} (0 = delete)</div>
        <div className="d-flex gap-1 align-items-center mb-2">
            <input
                type="number" value={form.inputValue} min={0} max={MAX_STACK} autoFocus
                aria-label={`${form.effect.slug} ${form.isPersistent ? "amount" : "level"}`}
                onChange={e => patch({ inputValue: e.target.value })}
                onKeyDown={e => { if (e.key === "Enter") confirm(); if (e.key === "Escape") close(); }}
                style={numberInputStyle}
            />
            <Button size="sm" variant="success" aria-label="Save" onClick={confirm}>✓</Button>
            <Button size="sm" variant="secondary" aria-label="Cancel" onClick={close}>✕</Button>
        </div>
    </>
);

function DamageTypeField({ value, onChange }) {
    const damageTypes = useGameDataStore(state => state.damageTypes);
    return (
        <>
            <div style={labelStyle}>Damage Type:</div>
            <select aria-label="Damage type" value={value} onChange={e => onChange(e.target.value)} style={fullWidthFieldStyle}>
                {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
            </select>
        </>
    );
}

function StackEditor({ stackEdit, counteract }) {
    const { form, patch, close } = stackEdit;
    return (
        <div className="mt-2" data-card-form>
            <LevelField form={stackEdit} />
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
                idPrefix="tt-dur-se" durationType={form.durationType} remaining={form.remaining}
                onDurationType={durationType => patch({ durationType })} onRemaining={remaining => patch({ remaining })}
            />
        </div>
    );
}

export default StackEditor;
