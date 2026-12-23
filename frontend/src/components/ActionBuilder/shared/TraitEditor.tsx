import { useState } from "react";
import { Button } from "react-bootstrap";
import DarkModal from "../../utility/DarkModal";
import Popout from "./Popout";
import TraitPicker from "./TraitPicker";
import type { Trait } from "../../../../../backend/types/action.ts";
import type { ItemCategory } from "./useSavedActions";

interface TraitEditorProps {
    traits: Trait[];
    onChange: (traits: Trait[]) => void;
    lockReason: (trait: Trait) => string | false;
    context: ItemCategory;
}

function traitText({ name, label = name, data }: Trait) {
    if (data == null) return label;
    return `${label} (${Object.values(data).join(" ")})`;
}

function TraitEditor({ traits, onChange, lockReason, context }: TraitEditorProps) {
    const [picking, setPicking] = useState(false);
    const close = () => setPicking(false);

    const add = (trait: Trait) => { onChange([...traits, trait]); close(); };
    const remove = (trait: Trait | undefined) => {
        if (!trait) return;
        const reason = lockReason(trait);
        if (reason) alert(reason);
        else onChange(traits.filter(t => t.name !== trait.name));
    };

    return (
        <div className="trait-editor">
            <Popout label="Traits" items={traits.map(traitText)} onRemove={i => remove(traits[i])} />
            <Button variant="outline-primary" size="sm" aria-label="Add trait" onClick={() => setPicking(true)}>Add</Button>
            <DarkModal centered={false} show={picking} onHide={close} aria-label="Add trait">
                <TraitPicker existing={traits} onConfirm={add} onCancel={close} context={context} />
            </DarkModal>
        </div>
    );
}

export default TraitEditor;
