import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import { useGameDataStore } from "../../store/gameDataStore";
import DarkModal from "../utility/DarkModal";
import PlainButton from "../utility/PlainButton";

interface AddModifierModalProps {
    title: string;
    hasValue: boolean;
    taken: string[];
    onAdd: (type: string, value: number) => void;
    onClose: () => void;
}

const DEFAULT_VALUE = 5;

function AddModifierModal({ title, hasValue, taken, onAdd, onClose }: AddModifierModalProps) {
    const damageTypes = useGameDataStore(state => state.damageTypes);
    const damageCategories = useGameDataStore(state => state.damageCategories);
    const [search, setSearch] = useState("");
    const [value, setValue] = useState(DEFAULT_VALUE);

    const offered = hasValue ? damageTypes : [...damageTypes, ...(damageCategories ?? [])];
    const available = offered.filter(type => !taken.includes(type) && type.toLowerCase().includes(search.toLowerCase()));

    return (
        <DarkModal show onHide={onClose} centered={false} title={title} footer={<Button variant="outline-secondary" onClick={onClose}>Done</Button>}>
            {hasValue && (
                <Form.Group className="d-flex align-items-center gap-4 mb-3" controlId="modifier-value">
                    <Form.Label className="mb-0">Value</Form.Label>
                    <Form.Control type="number" min="0" value={value} style={{ width: "80px" }} onChange={e => setValue(Number(e.target.value))} />
                </Form.Group>
            )}
            <Form.Control
                type="text" className="mb-3" autoFocus placeholder="Search damage types..." aria-label="Search damage types"
                value={search} onChange={e => setSearch(e.target.value)}
            />
            <div style={{ maxHeight: "350px", overflowY: "auto" }}>
                {available.length === 0 && <p className="text-muted">No damage types found.</p>}
                {available.map(type => (
                    <PlainButton key={type} className="list-choice d-block w-100 text-start" onClick={() => onAdd(type, value)}>{type}</PlainButton>
                ))}
            </div>
        </DarkModal>
    );
}

export default AddModifierModal;
