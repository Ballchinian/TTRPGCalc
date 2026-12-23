import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";

const ORDINALS = { 1: "st", 2: "nd", 3: "rd" };
const incrementLabel = (n) => (n === 1 ? "1st (no penalty)" : `${n}${ORDINALS[n] ?? "th"} (-${2 * (n - 1)} to hit)`);

const Choice = ({ label, className = "mb-3", children }) => (
    <fieldset className={className}>
        <legend className="small text-muted">{label}</legend>
        {children}
    </fieldset>
);

const Option = ({ picked, onPick, note, disabled, children }) => (
    <Button size="sm" disabled={disabled} aria-pressed={picked} variant={picked ? "warning" : "outline-light"} onClick={onPick}>
        {children}
        {note && <span className="d-block small fst-italic">{note}</span>}
    </Button>
);

const DamageTypeChoice = ({ versatile, value, onPick }) => (
    <Choice label="Damage type (versatile)">
        <div className="d-flex gap-2 flex-wrap">
            {versatile.damageTypes.map(type => (
                <Option key={type} picked={value === type} onPick={() => onPick(type)}>{type}</Option>
            ))}
        </div>
    </Choice>
);

const GripChoice = ({ grip, value, onPick }) => (
    <Choice label="Grip">
        <div className="d-flex gap-2 flex-wrap">
            {grip.options.map(o => (
                <Option key={o.id} picked={value === o.id} note={o.note} onPick={() => onPick(o.id)}>{o.label}</Option>
            ))}
        </div>
    </Choice>
);

const RangeChoice = ({ range, value, onPick }) => (
    <Choice label="Range increment">
        <Form.Select aria-label="Range increment" value={value} onChange={e => onPick(Number(e.target.value))}>
            {range.increments.map(n => <option key={n} value={n}>{incrementLabel(n)}</option>)}
        </Form.Select>
    </Choice>
);

const MovementChoice = ({ jousting, value, onPick }) => (
    <Choice label="Movement (jousting)">
        <Form.Check
            type="checkbox" id="jousting-moved"
            checked={value} onChange={e => onPick(e.target.checked)}
            label={`Moved at least 10 feet first (+1${jousting.die} damage)`}
        />
    </Choice>
);

const RiderChoice = ({ rider, value, onPick }) => (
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

function AttackOptionsModal({ choices: { versatile, rider, jousting, grip, range }, onConfirm, onCancel }) {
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
    const footer = (
        <>
            <Button variant="outline-light" onClick={onCancel}>Cancel</Button>
            <Button variant="warning" onClick={confirm}>Confirm Attack</Button>
        </>
    );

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
