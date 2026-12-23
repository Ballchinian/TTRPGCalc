import { useState, type ReactNode } from "react";
import { Button, Form } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";
import DialogButtons from "../../utility/DialogButtons";
import type { Grip } from "../../../../../backend/types/action.ts";
import type { RiderOption } from "../../../../../backend/types/classFeature.ts";
import type { AttackAnswers, AttackChoices } from "./action/attackChoices";

interface ChoiceProps {
    label: string;
    className?: string;
    children: ReactNode;
}

interface OptionProps {
    picked: boolean;
    onPick: () => void;
    note?: string | null;
    disabled?: boolean;
    children: ReactNode;
}

interface Question<Value> {
    value: Value | null;
    onPick: (value: Value) => void;
}

interface AttackOptionsModalProps {
    choices: AttackChoices;
    onConfirm: (answers: AttackAnswers) => void;
    onCancel: () => void;
}

const ORDINALS: Partial<Record<number, string>> = { 1: "st", 2: "nd", 3: "rd" };
const incrementLabel = (n: number) => (n === 1 ? "1st (no penalty)" : `${n}${ORDINALS[n] ?? "th"} (-${2 * (n - 1)} to hit)`);

const Choice = ({ label, className = "mb-3", children }: ChoiceProps) => (
    <fieldset className={className}>
        <legend className="small text-muted">{label}</legend>
        {children}
    </fieldset>
);

const Option = ({ picked, onPick, note, disabled, children }: OptionProps) => (
    <Button size="sm" disabled={disabled} aria-pressed={picked} variant={picked ? "warning" : "outline-light"} onClick={onPick}>
        {children}
        {note && <span className="d-block small fst-italic">{note}</span>}
    </Button>
);

const DamageTypeChoice = ({ versatile, value, onPick }: Question<string> & { versatile: NonNullable<AttackChoices["versatile"]> }) => (
    <Choice label="Damage type (versatile)">
        <div className="d-flex gap-2 flex-wrap">
            {versatile.damageTypes.map(type => (
                <Option key={type} picked={value === type} onPick={() => onPick(type)}>{type}</Option>
            ))}
        </div>
    </Choice>
);

const GripChoice = ({ grip, value, onPick }: Question<Grip> & { grip: NonNullable<AttackChoices["grip"]> }) => (
    <Choice label="Grip">
        <div className="d-flex gap-2 flex-wrap">
            {grip.options.map(o => (
                <Option key={o.id} picked={value === o.id} note={o.note} onPick={() => onPick(o.id)}>{o.label}</Option>
            ))}
        </div>
    </Choice>
);

const RangeChoice = ({ range, value, onPick }: Question<number> & { range: NonNullable<AttackChoices["range"]> }) => (
    <Choice label="Range increment">
        <Form.Select aria-label="Range increment" value={value ?? undefined} onChange={e => onPick(Number(e.target.value))}>
            {range.increments.map(n => <option key={n} value={n}>{incrementLabel(n)}</option>)}
        </Form.Select>
    </Choice>
);

const MovementChoice = ({ jousting, value, onPick }: Question<boolean> & { jousting: NonNullable<AttackChoices["jousting"]> }) => (
    <Choice label="Movement (jousting)">
        <Form.Check
            type="checkbox" id="jousting-moved"
            checked={!!value} onChange={e => onPick(e.target.checked)}
            label={`Moved at least 10 feet first (+1${jousting.die} damage)`}
        />
    </Choice>
);

const RiderChoice = ({ rider, value, onPick }: Question<string> & { rider: { options: RiderOption[] } }) => (
    <Choice label="Precise Strike" className="mb-1">
        <div className="d-flex flex-column gap-2">
            {rider.options.map(o => (
                <Option key={o.id} picked={value === o.id} disabled={!!o.spentReason} note={o.spentReason} onPick={() => onPick(o.id)}>
                    {o.label}{o.default && !o.spentReason ? " (default)" : ""}
                </Option>
            ))}
        </div>
    </Choice>
);

function AttackOptionsModal({ choices: { versatile, rider, jousting, grip, range }, onConfirm, onCancel }: AttackOptionsModalProps) {
    const pickable = (rider?.options ?? []).filter(o => !o.spentReason);
    const [damageType, setDamageType] = useState(versatile?.default ?? null);
    const [riderId, setRiderId] = useState((pickable.find(o => o.default) ?? pickable[0])?.id ?? null);
    const [moved, setMoved] = useState(false);
    const [hands, setHands] = useState(grip?.default ?? null);
    const [increment, setIncrement] = useState(range ? 1 : null);

    const confirm = () => onConfirm({
        damageType, moved, grip: hands, rangeIncrement: increment,
        riderOption: pickable.find(o => o.id === riderId) ?? null,
    });
    const footer = <DialogButtons onCancel={onCancel} variant="warning" confirm="Confirm Attack" onConfirm={confirm} />;

    return (
        <DarkModal show title="Attack Options" onHide={onCancel} footer={footer}>
            {versatile && <DamageTypeChoice versatile={versatile} value={damageType} onPick={setDamageType} />}
            {grip && <GripChoice grip={grip} value={hands} onPick={setHands} />}
            {range && <RangeChoice range={range} value={increment} onPick={setIncrement} />}
            {jousting && <MovementChoice jousting={jousting} value={moved} onPick={setMoved} />}
            {rider && <RiderChoice rider={rider} value={riderId} onPick={setRiderId} />}
        </DarkModal>
    );
}

export default AttackOptionsModal;
