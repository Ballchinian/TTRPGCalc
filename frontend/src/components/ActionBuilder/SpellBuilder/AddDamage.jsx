import { useState } from "react";
import { Form } from "react-bootstrap";
import { useGameDataStore } from "../../../store/gameDataStore";
import InputField from "../../utility/InputField";
import SelectField from "../../utility/SelectField";
import DialogForm from "../shared/DialogForm";
import parseDmgDie from "../../../utils/parseDmgDie";

const DEFAULT_RECOVERY_DC = 15;

const PersistentFields = ({ persistent, recoveryDC, onPersistent, onRecoveryDC }) => (
    <>
        <div className="mb-2">
            {[true, false].map(value => (
                <Form.Check
                    key={String(value)} type="radio" name="persistent" id={`persistent-${value}`}
                    label={`Persistent: ${value ? "True" : "False"}`} checked={persistent === value} onChange={() => onPersistent(value)}
                />
            ))}
        </div>
        {persistent && (
            <InputField
                label="Recovery DC (flat check to end)" className="mb-2" type="number" min={2} max={60}
                value={recoveryDC} onChange={e => onRecoveryDC(e.target.value)}
            />
        )}
    </>
);

function AddDamage({ onConfirm, onCancel }) {
    const damageTypes = useGameDataStore(state => state.damageTypes);
    const [dice, setDice] = useState("");
    const [damageType, setDamageType] = useState("");
    const [persistent, setPersistent] = useState(false);
    const [recoveryDC, setRecoveryDC] = useState(DEFAULT_RECOVERY_DC);
    const [errors, setErrors] = useState({});

    const confirm = () => {
        const number = parseDmgDie(dice);
        const problems = { ...number.errors, ...(!damageType && { damageType: "Select a damage type" }) };
        setErrors(problems);
        if (Object.keys(problems).length > 0) return;
        const ongoing = { category: "persistent", recoveryDC: Number(recoveryDC) || DEFAULT_RECOVERY_DC };
        onConfirm({ type: "damage", number, damageType, multiplier: 1, ...(persistent && ongoing) });
    };

    return (
        <DialogForm onConfirm={confirm} onCancel={onCancel}>
            <InputField
                label="Damage (XdY + c)" className="mb-2" type="text" placeholder="e.g. 2d6" error={errors.dmgDieNumbers}
                value={dice} onChange={e => { setDice(e.target.value); setErrors(p => ({ ...p, dmgDieNumbers: undefined })); }}
                onKeyDown={e => { if (e.key === "Enter") confirm(); }}
            />
            <SelectField
                label="Damage Type" className="mb-2" placeholder="Select damage type..." options={damageTypes} error={errors.damageType}
                value={damageType} onChange={e => { setDamageType(e.target.value); setErrors(p => ({ ...p, damageType: undefined })); }}
            />
            <PersistentFields persistent={persistent} recoveryDC={recoveryDC} onPersistent={setPersistent} onRecoveryDC={setRecoveryDC} />
        </DialogForm>
    );
}

export default AddDamage;
