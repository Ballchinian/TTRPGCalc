import { useState } from "react";
import InputField from "../../utility/InputField";
import DialogForm from "../shared/DialogForm";
import parseDmgDie from "../../../utils/parseDmgDie";

function AddHealing({ onConfirm, onCancel }) {
    const [dice, setDice] = useState("");
    const [error, setError] = useState(null);

    const confirm = () => {
        const number = parseDmgDie(dice);
        if (number.errors) setError(number.errors.dmgDieNumbers);
        else onConfirm({ type: "healing", number });
    };
    return (
        <DialogForm onConfirm={confirm} onCancel={onCancel}>
            <InputField
                label="Healing Amount (XdY + c)" className="mb-2" type="text" placeholder="e.g. 2d6" error={error}
                value={dice} onChange={e => { setDice(e.target.value); setError(null); }}
                onKeyDown={e => { if (e.key === "Enter") confirm(); }}
            />
        </DialogForm>
    );
}

export default AddHealing;
