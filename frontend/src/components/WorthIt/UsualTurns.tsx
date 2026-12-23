import { Form } from "react-bootstrap";
import SelectField from "../utility/SelectField";
import { ActionSelect } from "./OptionPicker";
import type { ChosenAction } from "../../../../backend/modules/worth/outcomes.ts";
import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { PickedUsual, UsualPicks } from "../../store/worthStore";

interface UsualTurnProps {
    char: Combatant;
    actions: ChosenAction[];
    usual: PickedUsual | null | undefined;
    opponents: Combatant[];
    onChange: (usual: PickedUsual) => void;
}

interface UsualTurnsProps {
    heroes: Combatant[];
    foes: Combatant[];
    usualById: UsualPicks;
    actionsOf: (char: Combatant) => ChosenAction[];
    onChange: (id: string, usual: PickedUsual) => void;
}

const TIMES = [1, 2, 3];

function UsualTurn({ char, actions, usual, opponents, onChange }: UsualTurnProps) {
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
                    <SelectField
                        arrow label="Times a turn" className="col-5 col-md-3" options={TIMES}
                        value={attack.times} onChange={e => onChange({ ...attack, times: Number(e.target.value) })}
                    />
                    <SelectField
                        arrow label="Target" className="col-7 col-md-4" options={opponents.map(o => ({ value: o.id, label: o.name }))}
                        value={attack.targetId ?? ""} onChange={e => onChange({ ...attack, targetId: e.target.value })}
                    />
                </>
            )}
        </div>
    );
}

function UsualTurns({ heroes, foes, usualById, actionsOf, onChange }: UsualTurnsProps) {
    const rowsFor = (chars: Combatant[], opponents: Combatant[]) => chars.map(c => (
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
