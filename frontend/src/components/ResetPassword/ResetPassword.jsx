import { useState } from "react";
import { Formik } from "formik";
import { Button, Card, Form } from "react-bootstrap";
import { useNavigate, useParams } from "react-router-dom";
import * as Yup from "yup";
import AccountField from "../account/AccountField";
import { newPasswordRules } from "../account/passwordRules";
import { postAuth } from "../account/postAuth";

const resetSchema = Yup.object().shape(newPasswordRules);
const REDIRECT_MS = 3000;
const DONE = { text: "Password successfully reset! Redirecting...", className: "text-success" };
const failed = (text) => ({ text, className: "text-danger" });

async function resetPassword(token, newPassword) {
    try {
        const { data } = await postAuth("/confirm-reset-password", { token, newPassword });
        return data.success ? DONE : failed("Failed to reset password. Please try again.");
    } catch (err) {
        console.error("Password reset error:", err);
        return failed("Server error, try again later");
    }
}

function ResetPassword() {
    const { token } = useParams();
    const navigate = useNavigate();
    const [result, setResult] = useState(null);
    const submit = async ({ password }) => {
        const outcome = await resetPassword(token, password);
        setResult(outcome);
        if (outcome === DONE) setTimeout(() => navigate("/"), REDIRECT_MS);
    };

    return (
        <main className="d-flex flex-column align-items-center justify-content-center mx-auto" style={{ minHeight: "80vh", maxWidth: "400px" }}>
            <Card className="w-100" style={{ padding: "20px" }}>
                <h2>Reset Your Password</h2>
                {result && <p role="status" className={result.className}>{result.text}</p>}
                <Formik initialValues={{ password: "", confirmPassword: "" }} validationSchema={resetSchema} onSubmit={submit}>
                    {({ handleSubmit, isSubmitting }) => (
                        <Form noValidate onSubmit={handleSubmit}>
                            <AccountField name="password" label="New password" type="password" autoComplete="new-password" />
                            <AccountField name="confirmPassword" label="Confirm new password" type="password" autoComplete="new-password" />
                            <Button type="submit" variant="success" className="w-100" disabled={isSubmitting}>Reset Password</Button>
                        </Form>
                    )}
                </Formik>
            </Card>
        </main>
    );
}

export default ResetPassword;
