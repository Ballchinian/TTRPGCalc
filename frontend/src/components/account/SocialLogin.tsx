import { useState } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import { FaFacebookF, FaGoogle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { setToken } from "../../auth";
import { facebookToken } from "./facebookToken";
import { signInWith } from "./postAuth";
import "./account.css";

interface SocialLoginProps {
    onLogin?: () => void;
    remember?: boolean;
}

const Divider = () => (
    <div className="d-flex align-items-center gap-2 my-3">
        <hr className="flex-fill" />
        <span className="text-muted small">or</span>
        <hr className="flex-fill" />
    </div>
);

function SocialLogin({ onLogin, remember = false }: SocialLoginProps) {
    const navigate = useNavigate();
    const [error, setError] = useState("");

    const exchange = async (provider: "google" | "facebook", access_token: string) => {
        try {
            const { ok, data } = await signInWith(`/${provider}`, { access_token, remember });
            if (!ok || !data.success) { setError(data.message || "Sign-in failed."); return; }
            setToken(data.accessToken ?? null);
            onLogin?.();
            navigate("/home");
        } catch (err) {
            console.error("OAuth exchange error:", err);
            setError("Server error, try again later");
        }
    };
    const googleLogin = useGoogleLogin({
        scope: "email profile",
        onSuccess: ({ access_token }) => exchange("google", access_token),
        onError: () => setError("Google sign-in was cancelled or failed."),
    });
    const facebookLogin = () => facebookToken().then(token => exchange("facebook", token), err => setError(err.message));

    return (
        <>
            <Divider />
            <button type="button" className="social-login facebook" onClick={facebookLogin}><FaFacebookF /> Login with Facebook</button>
            <button type="button" className="social-login google" onClick={() => googleLogin()}><FaGoogle /> Login with Google</button>
            {error && <div role="alert" className="text-danger small mt-1 text-center">{error}</div>}
        </>
    );
}

export default SocialLogin;
