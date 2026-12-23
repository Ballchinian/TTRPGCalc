import { useFormikContext } from "formik";
import InputField from "../utility/InputField";

function AccountField({ name, ...props }) {
    const { values, touched, errors, handleChange } = useFormikContext();
    return <InputField name={name} className="mb-3" value={values[name]} onChange={handleChange} error={touched[name] && errors[name]} {...props} />;
}

export default AccountField;
