import PlainButton from "../utility/PlainButton";
import { postAuth } from "./postAuth";

async function requestReset() {
    const email = prompt("Enter your email to receive a reset link:");
    if (!email) return;
    try {
        const { ok, data } = await postAuth("/request-reset-password", { email });
        alert(ok ? "Password reset email has been sent." : data.message || "Failed to send reset email.");
    } catch (err) {
        console.error("Password reset error:", err);
        alert("Server error. Please try again later.");
    }
}

const ForgotPassword = () => <PlainButton style={{ color: "#f0ad4e" }} onClick={requestReset}>Forgot Password?</PlainButton>;

export default ForgotPassword;
