import { useId } from "react";
import { Form } from "react-bootstrap";

const ArrowlessSelect = (props) => <Form.Control as="select" {...props} />;

function SelectField({ label, options, placeholder, error, className = "mb-4", as, arrow = false, ...control }) {
    const Select = arrow ? Form.Select : ArrowlessSelect;
    return (
        <Form.Group as={as} className={className} controlId={useId()}>
            <Form.Label>{label}</Form.Label>
            <Select isInvalid={!!error} {...control}>
                {placeholder && <option value="" disabled>{placeholder}</option>}
                {options.map(option => {
                    const { value, label: text } = typeof option === "object" ? option : { value: option, label: option };
                    return <option key={value} value={value}>{text}</option>;
                })}
            </Select>
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
        </Form.Group>
    );
}

export default SelectField;
