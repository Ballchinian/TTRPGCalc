import { useId } from "react";
import { Form } from "react-bootstrap";

const listStyle = { listStyle: "none", paddingLeft: 0, margin: "0 0 12px" };
const BONUS_TYPES = ["circumstance", "item", "status"];

function BonusInputs({ bonuses, onChange }) {
    const id = useId();
    return (
        <ul style={listStyle}>
            {BONUS_TYPES.map(type => (
                <Form.Group as="li" key={type} className="mb-2" controlId={`${id}-${type}`}>
                    <Form.Label className="mb-0">{type} Bonuses:</Form.Label>
                    <Form.Control
                        type="number" value={bonuses?.[type] ?? 0}
                        onChange={e => onChange({ ...bonuses, [type]: Number(e.target.value) })}
                    />
                </Form.Group>
            ))}
        </ul>
    );
}

export default BonusInputs;
