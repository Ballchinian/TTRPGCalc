import { Button } from "react-bootstrap";
import SearchbarToggle from "../../../utility/searchbarToggle";
import ConditionSourcePicker from "../ConditionSourcePicker";
import DurationPicker from "./DurationPicker";
import { fullWidthFieldStyle } from "./fieldStyles";
import UnseenByPicker from "./UnseenByPicker";

const UNSEEN_SLUGS = new Set(["hidden", "undetected", "concealed"]);
const sectionLabelStyle = { marginBottom: "4px", color: "white" };

function PersistentDamageFields({ pending, patch, damageTypes }) {
    return (
        <>
            <select value={pending.damageType ?? ""} onChange={e => patch({ damageType: e.target.value })} style={fullWidthFieldStyle}>
                <option value="">-- Damage type --</option>
                {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
            </select>
            <input
                type="number" min={1} placeholder="Amount"
                value={pending.damageAmount ?? 1}
                onChange={e => patch({ damageAmount: Math.max(1, parseInt(e.target.value) || 1) })}
                onWheel={e => e.preventDefault()}
                style={fullWidthFieldStyle}
            />
        </>
    );
}

function PendingEffectForm({ card, damageTypes }) {
    const { pendingEffect: pending, setPendingEffect, setAddingEffect } = card;
    const patch = (fields) => setPendingEffect(p => ({ ...p, ...fields }));
    const isPersistent = pending.name === "persistent";
    return (
        <div style={{ fontSize: "13px" }}>
            <div style={sectionLabelStyle}>{isPersistent ? "Persistent Damage" : `${pending.name}: Duration`}</div>
            {isPersistent && <PersistentDamageFields pending={pending} patch={patch} damageTypes={damageTypes} />}
            <DurationPicker
                idPrefix="tt-dur-cc"
                durationType={pending.durationType}
                remaining={pending.remaining}
                hasActiveActor={card.hasActiveActor}
                onDurationType={durationType => patch({ durationType })}
                onRemaining={remaining => patch({ remaining })}
            />
            {UNSEEN_SLUGS.has(pending.name?.toLowerCase()) && (
                <UnseenByPicker
                    observers={card.otherCombatants}
                    against={pending.against}
                    onChange={next => setPendingEffect(p => ({ ...p, against: next(p.against ?? []) }))}
                />
            )}
            <div style={sectionLabelStyle}>Source</div>
            <ConditionSourcePicker
                value={pending.source}
                onChange={source => patch({ source })}
                title="Who or what applied this, so the battle records where its damage came from."
            />
            <div style={{ display: "flex", gap: "4px" }}>
                <Button size="sm" variant="success" className="w-100" onClick={card.handleConfirmEffect}>Add</Button>
                <Button size="sm" variant="secondary" className="w-100" onClick={() => { setPendingEffect(null); setAddingEffect(false); }}>Cancel</Button>
            </div>
        </div>
    );
}

function AddEffectPanel({ character, card, damageTypes }) {
    if (!card.addingEffect) {
        return (
            <Button
                variant="outline-info" className="w-100 mt-3"
                onClick={e => { e.stopPropagation(); if (character.name) card.setAddingEffect(true); }}
            >
                Add Effect
            </Button>
        );
    }
    return (
        <div className="mt-3" onClick={e => e.stopPropagation()}>
            {card.pendingEffect ? (
                <PendingEffectForm card={card} damageTypes={damageTypes} />
            ) : (
                <SearchbarToggle
                    placeholder="Search effects..."
                    list={card.filteredEffects}
                    getLabel={item => item}
                    onSelect={card.handleSelectEffect}
                    onBlur={() => card.setAddingEffect(false)}
                />
            )}
        </div>
    );
}

export default AddEffectPanel;
