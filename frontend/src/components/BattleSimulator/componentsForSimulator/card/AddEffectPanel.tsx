import { useMemo, type CSSProperties } from "react";
import { Button } from "react-bootstrap";
import { effectLabel } from "../../../../data/effectNames";
import { combatantsOf } from "../../../../store/battle/combatants";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import SearchbarToggle from "../../../utility/searchbarToggle";
import ConditionSourcePicker from "../ConditionSourcePicker";
import DurationPicker from "./DurationPicker";
import UnseenByPicker from "./UnseenByPicker";
import { useEffectForm, type EffectForm, type PendingEffect } from "./useEffectForm";
import type { Combatant } from "../../../../../../backend/types/combatant.ts";

type OpenForm = EffectForm & { pending: PendingEffect };

const UNSEEN_SLUGS = new Set(["hidden", "undetected", "concealed"]);
const sectionLabelStyle: CSSProperties = { marginBottom: "4px", color: "white" };

function PersistentDamageFields({ pending, patch }: Pick<OpenForm, "pending" | "patch">) {
    const damageTypes = useGameDataStore(state => state.damageTypes);
    return (
        <>
            <select aria-label="Damage type" value={pending.damageType} onChange={e => patch({ damageType: e.target.value })} className="small-field w-100 mb-1">
                <option value="">-- Damage type --</option>
                {(damageTypes ?? []).map(t => <option key={t} value={t.toLowerCase()}>{t}</option>)}
            </select>
            <input
                type="number" min={1} placeholder="Amount" aria-label="Damage amount"
                value={pending.damageAmount}
                onChange={e => patch({ damageAmount: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                onWheel={e => e.preventDefault()}
                className="small-field w-100 mb-1"
            />
        </>
    );
}

function PendingEffectForm({ character, form, pending }: { character: Combatant; form: EffectForm; pending: PendingEffect }) {
    const { patch } = form;
    const parties = useBattleStore(state => state.parties);
    const isPersistent = pending.name === "persistent";
    return (
        <div style={{ fontSize: "13px" }}>
            <div style={sectionLabelStyle}>{isPersistent ? "Persistent Damage" : `${effectLabel(pending.name)}: Duration`}</div>
            {isPersistent && <PersistentDamageFields pending={pending} patch={patch} />}
            <DurationPicker
                durationType={pending.durationType} remaining={pending.remaining}
                onDurationType={durationType => patch({ durationType })} onRemaining={remaining => patch({ remaining })}
            />
            {UNSEEN_SLUGS.has(pending.name.toLowerCase()) && (
                <UnseenByPicker
                    observers={combatantsOf(parties).filter(c => c.id !== character.id)}
                    against={pending.against} onChange={against => patch({ against })}
                />
            )}
            <div style={sectionLabelStyle}>Applied by</div>
            <ConditionSourcePicker value={pending.appliedBy} onChange={appliedBy => patch({ appliedBy })} />
            <div style={{ display: "flex", gap: "4px" }}>
                <Button size="sm" variant="success" className="w-100" onClick={form.confirm}>Add</Button>
                <Button size="sm" variant="secondary" className="w-100" onClick={form.close}>Cancel</Button>
            </div>
        </div>
    );
}

function AddEffectPanel({ character }: { character: Combatant }) {
    const form = useEffectForm(character);
    const globalEffects = useGameDataStore(state => state.globalEffects);
    const effectNames = useMemo(() => globalEffects.map(e => e.name), [globalEffects]);

    if (!form.adding) {
        return (
            <Button variant="outline-info" className="w-100 mt-3" onClick={form.open}>
                Add Effect
            </Button>
        );
    }
    return (
        <div className="mt-3" data-card-form>
            {form.pending ? (
                <PendingEffectForm character={character} form={form} pending={form.pending} />
            ) : (
                <SearchbarToggle placeholder="Search effects..." list={effectNames} getLabel={effectLabel} onSelect={form.pick} onBlur={form.close} />
            )}
        </div>
    );
}

export default AddEffectPanel;
