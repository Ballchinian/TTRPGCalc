import { useId } from "react";
import { Form } from "react-bootstrap";

function InputField({ label, error, className = "mb-4", as, ...control }) {
    return (
        <Form.Group as={as} className={className} controlId={useId()}>
            <Form.Label>{label}</Form.Label>
            <Form.Control isInvalid={!!error} {...control} />
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
        </Form.Group>
    );
}

export default InputField;
