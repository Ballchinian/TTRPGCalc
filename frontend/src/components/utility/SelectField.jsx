import { useId } from "react";
import { Form } from "react-bootstrap";

//options are strings, or { value, label } where the two differ
function SelectField({ label, options, placeholder, error, className = "mb-4", as, ...control }) {
    return (
        <Form.Group as={as} className={className} controlId={useId()}>
            <Form.Label>{label}</Form.Label>
            <Form.Control as="select" isInvalid={!!error} {...control}>
                {placeholder && <option value="" disabled>{placeholder}</option>}
                {options.map(option => {
                    const { value, label: text } = typeof option === "object" ? option : { value: option, label: option };
                    return <option key={value} value={value}>{text}</option>;
                })}
            </Form.Control>
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
        </Form.Group>
    );
}

export default SelectField;
