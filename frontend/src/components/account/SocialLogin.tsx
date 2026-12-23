import { useState } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import { FaFacebookF, FaGoogle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { setToken } from "../../auth";
import { facebookToken } from "./facebookToken";
import JoinLoginDialog from "./JoinLoginDialog";
import { signInWith } from "./postAuth";
import "./account.css";

interface SocialLoginProps {
    onLogin?: () => void;
    remember?: boolean;
}

interface ProviderLogin {
    provider: keyof typeof PROVIDER_NAMES;
    access_token: string;
}

const PROVIDER_NAMES = { google: "Google", facebook: "Facebook" };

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
    const [joining, setJoining] = useState<ProviderLogin | null>(null);

    //Resolves to what went wrong, or to nothing
    const exchange = async (login: ProviderLogin, password?: string) => {
        try {
            const { ok, data } = await signInWith(`/${login.provider}`, { access_token: login.access_token, remember, password });
            if (data.needsPassword && password === undefined) { setJoining(login); return; }
            if (!ok || !data.success) return data.message || "Sign-in failed.";
            setToken(data.accessToken ?? null);
            onLogin?.();
            navigate("/home");
        } catch (err) {
            console.error("OAuth exchange error:", err);
            return "Server error, try again later";
        }
    };
    const start = async (login: ProviderLogin) => setError(await exchange(login) ?? "");
    const googleLogin = useGoogleLogin({
        scope: "email profile",
        onSuccess: ({ access_token }) => start({ provider: "google", access_token }),
        onError: () => setError("Google sign-in was cancelled or failed."),
    });
    const facebookLogin = () => facebookToken()
        .then(access_token => start({ provider: "facebook", access_token }), err => setError(err.message));

    return (
        <>
            <Divider />
            <button type="button" className="social-login facebook" onClick={facebookLogin}><FaFacebookF /> Login with Facebook</button>
            <button type="button" className="social-login google" onClick={() => googleLogin()}><FaGoogle /> Login with Google</button>
            {error && <div role="alert" className="text-danger small mt-1 text-center">{error}</div>}
            {joining && (
                <JoinLoginDialog
                    providerName={PROVIDER_NAMES[joining.provider]}
                    onJoin={password => exchange(joining, password)}
                    onCancel={() => setJoining(null)}
                />
            )}
        </>
    );
}

export default SocialLogin;
