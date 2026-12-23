import { useState } from "react";
import { Button, Modal } from "react-bootstrap";
import Popout from "./Popout";
import TraitPicker from "./TraitPicker";

function traitText({ label, data }) {
    if (data == null) return label;
    return `${label} (${typeof data === "object" ? Object.values(data).join(" ") : data})`;
}

function TraitEditor({ traits, onChange, lockReason, context }) {
    const [picking, setPicking] = useState(false);
    const close = () => setPicking(false);

    const add = (trait) => { onChange([...traits, trait]); close(); };
    const remove = (trait) => {
        const reason = lockReason(trait);
        if (reason) alert(reason);
        else onChange(traits.filter(t => t.name !== trait.name));
    };

    return (
        <div className="trait-editor">
            <Popout label="Traits" items={traits.map(traitText)} onRemove={i => remove(traits[i])} />
            <Button variant="outline-primary" size="sm" aria-label="Add trait" onClick={() => setPicking(true)}>Add</Button>
            <Modal show={picking} onHide={close} aria-label="Add trait">
                <Modal.Body>
                    <TraitPicker existing={traits} onConfirm={add} onCancel={close} context={context} />
                </Modal.Body>
            </Modal>
        </div>
    );
}

export default TraitEditor;
