import { Form } from "react-bootstrap";
import { ActionSelect } from "./OptionPicker";

const TIMES = [1, 2, 3];

function UsualTurn({ char, actions, usual, opponents, onChange }) {
    const field = (name) => `usual-${char.id}-${name}`;
    const pickAction = (action) => onChange(action
        ? { ...action, times: usual?.times || 1, targetId: usual?.targetId ?? opponents[0]?.id ?? null }
        : { type: "weapon", name: "", times: 0, targetId: null });
    const attacking = usual?.times > 0;

    return (
        <div className="row g-2 align-items-end mb-3">
            <div className="col-12 col-md-5">
                <Form.Label htmlFor={field("action")}>{char.name}</Form.Label>
                <ActionSelect id={field("action")} actions={actions} value={attacking ? usual : null} emptyLabel="Doesn't attack" onChange={pickAction} />
            </div>
            {attacking && (
                <>
                    <div className="col-5 col-md-3">
                        <Form.Label htmlFor={field("times")}>Times a turn</Form.Label>
                        <Form.Select id={field("times")} value={usual.times} onChange={e => onChange({ ...usual, times: Number(e.target.value) })}>
                            {TIMES.map(n => <option key={n} value={n}>{n}</option>)}
                        </Form.Select>
                    </div>
                    <div className="col-7 col-md-4">
                        <Form.Label htmlFor={field("target")}>Target</Form.Label>
                        <Form.Select id={field("target")} value={usual.targetId ?? ""} onChange={e => onChange({ ...usual, targetId: e.target.value })}>
                            {opponents.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </Form.Select>
                    </div>
                </>
            )}
        </div>
    );
}

//What everyone does on a turn that is not being judged. The gain from a debuff comes from here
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
