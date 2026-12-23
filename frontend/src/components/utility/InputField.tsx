import { useId, type ElementType, type InputHTMLAttributes, type ReactNode } from "react";
import { Form } from "react-bootstrap";

export interface InputFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "value"> {
    label: ReactNode;
    error?: ReactNode;
    as?: ElementType;
    size?: "sm" | "lg";
    value?: string | number;
}

function InputField({ label, error, className = "mb-4", as, ...control }: InputFieldProps) {
    return (
        <Form.Group as={as} className={className} controlId={useId()}>
            <Form.Label>{label}</Form.Label>
            <Form.Control isInvalid={!!error} {...control} />
            <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
        </Form.Group>
    );
}

export default InputField;
