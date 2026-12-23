import InputField from "./InputField";
import SelectField from "./SelectField";

interface FormFieldProps {
    field: {
        type: string;
        label: string;
        options?: readonly string[];
        placeholder?: string;
        min?: number;
        max?: number;
    };
    value: string | number | null | undefined;
    onChange: (value: string | number) => void;
    error?: string;
}

function FormField({ field: { type, label, options, placeholder, min, max }, value, onChange, error }: FormFieldProps) {
    const shared = { label, error, className: "mb-2" };
    if (type === "select") {
        return <SelectField {...shared} options={options ?? []} placeholder="Select..." value={value ?? ""} onChange={e => onChange(e.target.value)} />;
    }
    if (type === "number") {
        return <InputField {...shared} type="number" min={min} max={max} value={value ?? min ?? 0} onChange={e => onChange(Number(e.target.value))} />;
    }
    return <InputField {...shared} type="text" placeholder={placeholder} value={value ?? ""} onChange={e => onChange(e.target.value)} />;
}

export default FormField;
