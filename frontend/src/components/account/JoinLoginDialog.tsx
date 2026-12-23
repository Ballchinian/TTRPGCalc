import { Formik, type FormikHelpers } from "formik";
import { Form } from "react-bootstrap";
import * as Yup from "yup";
import DarkModal from "../utility/DarkModal";
import DialogButtons from "../utility/DialogButtons";
import AccountField from "./AccountField";
import ForgotPassword from "./ForgotPassword";

interface JoinLoginDialogProps {
    providerName: string;
    //Resolves to what went wrong, or to nothing
    onJoin: (password: string) => Promise<string | undefined>;
    onCancel: () => void;
}

const BLANK = { password: "" };
const passwordSchema = Yup.object().shape({ password: Yup.string().required("Password is required") });

function JoinLoginDialog({ providerName, onJoin, onCancel }: JoinLoginDialogProps) {
    const join = async ({ password }: typeof BLANK, { setErrors }: FormikHelpers<typeof BLANK>) => {
        const problem = await onJoin(password);
        if (problem) setErrors({ password: problem });
    };

    return (
        <Formik initialValues={BLANK} validationSchema={passwordSchema} onSubmit={join}>
            {({ handleSubmit, submitForm, isSubmitting }) => (
                <DarkModal
                    show onHide={onCancel} title="Enter your password once"
                    footer={<DialogButtons onCancel={onCancel} confirm="Sign In" onConfirm={submitForm} busy={isSubmitting} />}
                >
                    <Form noValidate onSubmit={handleSubmit}>
                        <p>
                            An account with this email already has a password. Enter it to add {providerName} to that
                            account. After that, {providerName} signs you in on its own.
                        </p>
                        <AccountField name="password" label="Password" type="password" autoComplete="current-password" autoFocus />
                        <p className="small mb-0">
                            Don't know it, or never made one? Reset it by email, then log in with {providerName} again
                            and enter the new password. <ForgotPassword />
                        </p>
                    </Form>
                </DarkModal>
            )}
        </Formik>
    );
}

export default JoinLoginDialog;
