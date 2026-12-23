import { useId, type ChangeEvent, type ElementType, type ReactNode, type SelectHTMLAttributes } from "react";
import { Form, type FormControlProps } from "react-bootstrap";

export type SelectOption = string | number | { value: string | number; label: string };

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size" | "value" | "onChange"> {
    label: ReactNode;
    options: readonly SelectOption[];
    placeholder?: string;
    error?: ReactNode;
    as?: ElementType;
    arrow?: boolean;
    size?: "sm" | "lg";
    value: string | number;
    onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
}

const ArrowlessSelect = (props: FormControlProps) => <Form.Control as="select" {...props} />;

function SelectField({ label, options, placeholder, error, className = "mb-4", as, arrow = false, ...control }: SelectFieldProps) {
    const Select: ElementType = arrow ? Form.Select : ArrowlessSelect;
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
