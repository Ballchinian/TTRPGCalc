import { useState, type CSSProperties } from "react";
import { Formik, type FormikHelpers } from "formik";
import { Button, Card, Form } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";
import * as Yup from "yup";
import { setToken } from "../../auth";
import AccountField from "../account/AccountField";
import ForgotPassword from "../account/ForgotPassword";
import { signInWith } from "../account/postAuth";
import SocialLogin from "../account/SocialLogin";

interface Credentials {
    email: string;
    password: string;
}

type SignIn = (credentials: Credentials, helpers: FormikHelpers<Credentials>) => Promise<void>;

interface LoginFormProps {
    onSubmit: SignIn;
    remember: boolean;
    setRemember: (remember: boolean) => void;
}

const loginSchema = Yup.object().shape({
    email: Yup.string().email("Invalid email").required("Email is required"),
    password: Yup.string().required("Password is required"),
});

const APP_TAGLINE = "Build characters, simulate tabletop RPG encounters turn by turn, and see exactly where every point of damage comes from.";
const titleStyle: CSSProperties = { fontSize: "28px", fontWeight: 700, color: "#fff" };
const linkStyle: CSSProperties = { color: "#f0ad4e" };

function LoginForm({ onSubmit, remember, setRemember }: LoginFormProps) {
    return (
        <Formik initialValues={{ email: "", password: "" }} validationSchema={loginSchema} onSubmit={onSubmit}>
            {({ handleSubmit, isSubmitting }) => (
                <Form noValidate onSubmit={handleSubmit}>
                    <AccountField name="email" label="Email" type="email" placeholder="Enter your email" autoComplete="username" />
                    <AccountField name="password" label="Password" type="password" placeholder="Enter your password" autoComplete="current-password" />
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 small">
                        <Form.Check type="checkbox" id="rememberMe" label="Remember me for 30 days" checked={remember} onChange={e => setRemember(e.target.checked)} />
                        <ForgotPassword />
                    </div>
                    <Button type="submit" variant="success" className="w-100" disabled={isSubmitting}>Sign In</Button>
                </Form>
            )}
        </Formik>
    );
}

function LoginPage({ onLogin }: { onLogin?: () => void }) {
    const navigate = useNavigate();
    const [remember, setRemember] = useState(false);
    const signIn: SignIn = async (credentials, { setErrors }) => {
        try {
            const { data } = await signInWith("/login", { ...credentials, remember });
            if (!data.success) { setErrors({ email: "Incorrect email or password" }); return; }
            setToken(data.accessToken ?? null);
            onLogin?.();
            navigate("/home");
        } catch (err) {
            console.error("Request failed:", err);
            setErrors({ email: "Server error, try again later" });
        }
    };

    return (
        <main className="d-flex align-items-center justify-content-center p-3" style={{ minHeight: "100vh" }}>
            <Card className="w-100" style={{ maxWidth: "380px" }}>
                <Card.Body className="p-4">
                    <h1 className="text-center mb-1" style={titleStyle}>TTRPG Calculator</h1>
                    <p className="text-center small mb-4">{APP_TAGLINE}</p>
                    <LoginForm onSubmit={signIn} remember={remember} setRemember={setRemember} />
                    <SocialLogin onLogin={onLogin} remember={remember} />
                    <div className="text-center small mt-3">
                        <Link to="/register" className="text-reset">New here? <span style={linkStyle}>Create an account</span></Link>
                    </div>
                    <div className="text-center small mt-2">
                        <Link to="/example-battle" className="text-reset">Or <span style={linkStyle}>read an example battle</span> first, no account needed</Link>
                    </div>
                </Card.Body>
            </Card>
        </main>
    );
}

export default LoginPage;
