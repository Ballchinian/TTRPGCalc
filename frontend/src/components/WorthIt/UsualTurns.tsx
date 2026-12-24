import { Form } from "react-bootstrap";
import SelectField from "../utility/SelectField";
import { ActionSelect } from "./OptionPicker";
import type { ChosenAction } from "../../../../backend/modules/worth/outcomes.ts";
import type { PickedUsual, UsualPicks } from "../../store/worthStore";
import type { Named } from "./worthWords";

interface UsualTurnProps {
    char: Named;
    actions: ChosenAction[];
    times: number[];
    usual: PickedUsual | null | undefined;
    opponents: Named[];
    onChange: (usual: PickedUsual) => void;
}

interface UsualTurnsProps<Someone extends Named> {
    heroes: Someone[];
    foes: Someone[];
    usualById: UsualPicks;
    actionsOf: (char: Someone) => ChosenAction[];
    timesFor: (char: Someone) => number[];
    onChange: (id: string, usual: PickedUsual) => void;
}

function UsualTurn({ char, actions, times, usual, opponents, onChange }: UsualTurnProps) {
    const actionId = `usual-${char.id}-action`;
    const pickAction = (action: ChosenAction | null) => onChange(action
        ? { ...action, times: usual?.times || 1, targetId: usual?.targetId ?? opponents[0]?.id ?? null }
        : { type: "weapon", name: "", times: 0, targetId: null });
    const attack = usual && usual.times > 0 ? usual : null;

    return (
        <div className="row g-2 align-items-end mb-3">
            <div className="col-12 col-md-5">
                <Form.Label htmlFor={actionId}>{char.name}</Form.Label>
                <ActionSelect id={actionId} actions={actions} value={attack} emptyLabel="Doesn't attack" onChange={pickAction} />
            </div>
            {attack && (
                <>
                    {times.length > 1 && (
                        <SelectField
                            arrow label="Times a turn" className="col-5 col-md-3" options={times}
                            value={attack.times} onChange={e => onChange({ ...attack, times: Number(e.target.value) })}
                        />
                    )}
                    <SelectField
                        arrow label="Target" className="col-7 col-md-4" options={opponents.map(o => ({ value: o.id, label: o.name }))}
                        value={attack.targetId ?? ""} onChange={e => onChange({ ...attack, targetId: e.target.value })}
                    />
                </>
            )}
        </div>
    );
}

function UsualTurns<Someone extends Named>({ heroes, foes, usualById, actionsOf, timesFor, onChange }: UsualTurnsProps<Someone>) {
    const rowsFor = (chars: Someone[], opponents: Someone[]) => chars.map(c => (
        <UsualTurn
            key={c.id} char={c} actions={actionsOf(c)} times={timesFor(c)} usual={usualById[c.id]} opponents={opponents}
            onChange={action => onChange(c.id, action)}
        />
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
