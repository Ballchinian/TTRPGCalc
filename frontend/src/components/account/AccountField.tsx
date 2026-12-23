import { useFormikContext } from "formik";
import InputField, { type InputFieldProps } from "../utility/InputField";

function AccountField({ name, ...props }: InputFieldProps & { name: string }) {
    const { values, touched, errors, handleChange } = useFormikContext<Record<string, string>>();
    return <InputField name={name} className="mb-3" value={values[name]} onChange={handleChange} error={touched[name] && errors[name]} {...props} />;
}

export default AccountField;
