import { Formik, type FormikHelpers } from "formik";
import { Button, Card, Form } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import * as Yup from "yup";
import AccountField from "../account/AccountField";
import { newPasswordRules } from "../account/passwordRules";
import { postAuth } from "../account/postAuth";
import SocialLogin from "../account/SocialLogin";

const registerSchema = Yup.object().shape({
    name: Yup.string().required("Name is required"),
    email: Yup.string().email("Invalid email").required("Email is required"),
    ...newPasswordRules,
});
const BLANK = { name: "", email: "", password: "", confirmPassword: "" };

function RegisterPage({ onLogin }: { onLogin?: () => void }) {
    const navigate = useNavigate();
    const register = async ({ name, email, password }: typeof BLANK, { setErrors }: FormikHelpers<typeof BLANK>) => {
        try {
            const { data } = await postAuth("/register", { name, email, password });
            if (data.success) { navigate("/"); return; }
            const field = data.message?.toLowerCase().includes("email") ? "email" : "name";
            setErrors({ [field]: data.message || "Registration failed" });
        } catch (err) {
            console.error("Request failed:", err);
            setErrors({ name: "Server error, try again later" });
        }
    };

    return (
        <main className="d-flex justify-content-center align-items-center" style={{ minHeight: "100vh" }}>
            <Card>
                <Card.Body>
                    <Card.Header as="h1" className="mb-3 fs-6">Create an Account</Card.Header>
                    <p className="text-muted small mb-4">
                        Free. It is what your characters, weapons and spells are stored
                        against, so they follow you between browsers instead of living in this one.
                    </p>
                    <Formik initialValues={BLANK} validationSchema={registerSchema} onSubmit={register}>
                        {({ handleSubmit }) => (
                            <Form noValidate onSubmit={handleSubmit}>
                                <AccountField name="name" label="Name" type="text" autoComplete="name" />
                                <AccountField name="email" label="Email" type="email" autoComplete="username" />
                                <AccountField name="password" label="Password" type="password" autoComplete="new-password" />
                                <AccountField name="confirmPassword" label="Confirm Password" type="password" autoComplete="new-password" />
                                <Button className="mt-4 w-100" type="submit" variant="success">Register</Button>
                            </Form>
                        )}
                    </Formik>
                    <SocialLogin onLogin={onLogin} />
                </Card.Body>
            </Card>
        </main>
    );
}

export default RegisterPage;
