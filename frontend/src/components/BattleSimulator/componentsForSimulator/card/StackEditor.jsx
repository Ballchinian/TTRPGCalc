import { Button } from "react-bootstrap";
import DurationPicker from "./DurationPicker";
import { fullWidthFieldStyle, numberInputStyle } from "./fieldStyles";

const stackLevelLabelStyle = { marginBottom: "4px", color: "white", fontSize: "13px" };
const stackDurLabelStyle = { fontSize: "12px", color: "#ccc", marginBottom: "4px" };

//Changes the level, damage type or duration of a condition already on the card
function StackEditor({ card, damageTypes }) {
    const { stackEdit, setStackEdit, handleConfirmStackEdit: confirm } = card;
    const patch = (fields) => setStackEdit(s => ({ ...s, ...fields }));
    const { effect, isPersistent } = stackEdit;
    return (
        <div className="mt-2" onClick={e => e.stopPropagation()}>
            <div style={stackLevelLabelStyle}>{effect.slug}: {isPersistent ? "Amount" : "Level"} (0 = delete)</div>
            <div className="d-flex gap-1 align-items-center mb-2">
                <input
                    type="number" value={stackEdit.inputValue} min={0} max={card.MAX_STACK} autoFocus
                    onChange={e => patch({ inputValue: e.target.value })}
                    onKeyDown={e => { if (e.key === "Enter") confirm(); if (e.key === "Escape") setStackEdit(null); }}
                    style={numberInputStyle}
                />
                <Button size="sm" variant="success" onClick={confirm}>✓</Button>
                <Button size="sm" variant="secondary" onClick={() => setStackEdit(null)}>✕</Button>
            </div>
            {isPersistent && (
                <>
                    <div style={stackDurLabelStyle}>Damage Type:</div>
                    <select value={stackEdit.damageType ?? ""} onChange={e => patch({ damageType: e.target.value })} style={fullWidthFieldStyle}>
                        {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
                    </select>
                </>
            )}
            {card.counteractActor && !isPersistent && (
                <Button
                    size="sm" variant="outline-primary" className="w-100 mb-2"
                    title={`${card.counteractActor.name} rolls a counteract check against this effect`}
                    onClick={() => { card.setCounteracting(effect); setStackEdit(null); }}
                >
                    Counteract
                </Button>
            )}
            <div style={stackDurLabelStyle}>Duration:</div>
            <DurationPicker
                idPrefix="tt-dur-se"
                durationType={stackEdit.durationType}
                remaining={stackEdit.remaining}
                hasActiveActor={card.hasActiveActor}
                onDurationType={durationType => patch({ durationType })}
                onRemaining={remaining => patch({ remaining })}
            />
        </div>
    );
}

export default StackEditor;
