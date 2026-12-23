import { Form } from "react-bootstrap";
import SelectField from "../utility/SelectField";
import { ActionSelect } from "./OptionPicker";

const TIMES = [1, 2, 3];

function UsualTurn({ char, actions, usual, opponents, onChange }) {
    const actionId = `usual-${char.id}-action`;
    const pickAction = (action) => onChange(action
        ? { ...action, times: usual?.times || 1, targetId: usual?.targetId ?? opponents[0]?.id ?? null }
        : { type: "weapon", name: "", times: 0, targetId: null });
    const attacking = usual?.times > 0;

    return (
        <div className="row g-2 align-items-end mb-3">
            <div className="col-12 col-md-5">
                <Form.Label htmlFor={actionId}>{char.name}</Form.Label>
                <ActionSelect id={actionId} actions={actions} value={attacking ? usual : null} emptyLabel="Doesn't attack" onChange={pickAction} />
            </div>
            {attacking && (
                <>
                    <SelectField
                        arrow label="Times a turn" className="col-5 col-md-3" options={TIMES}
                        value={usual.times} onChange={e => onChange({ ...usual, times: Number(e.target.value) })}
                    />
                    <SelectField
                        arrow label="Target" className="col-7 col-md-4" options={opponents.map(o => ({ value: o.id, label: o.name }))}
                        value={usual.targetId ?? ""} onChange={e => onChange({ ...usual, targetId: e.target.value })}
                    />
                </>
            )}
        </div>
    );
}

function UsualTurns({ heroes, foes, usualById, actionsOf, onChange }) {
    const rowsFor = (chars, opponents) => chars.map(c => (
        <UsualTurn key={c.id} char={c} actions={actionsOf(c)} usual={usualById[c.id]} opponents={opponents} onChange={action => onChange(c.id, action)} />
    ));
    return (
        <details className="border border-secondary rounded p-3 mb-3">
            <summary className="fw-semibold">What everyone does on a usual turn</summary>
            <p className="mt-2">Each creature repeats this every turn. The more your party attacks a weakened enemy, the more weakening it is worth.</p>
            {rowsFor(heroes, foes)}
            {rowsFor(foes, heroes)}
        </details>
    );
}

export default UsualTurns;
