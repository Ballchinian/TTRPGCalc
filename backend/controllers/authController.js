import { FRONTEND_BASE_URL } from "../config/mainConfig.js";
import User from "../models/userModel.js";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import dotenv from "dotenv";
dotenv.config();

const REFRESH_TTL = 7 * 24 * 60 * 60 * 1000;

//Verifies Google ID tokens. The audience is checked against our own client id on every verify call.
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

/* Email transport (module-level singleton so the SMTP connection pool is reused across requests).
   Provider-agnostic: set SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS to send through any SMTP service
   (Resend, Brevo, SendGrid, ...). Falls back to the original Gmail service when SMTP_HOST is unset,
   so the existing EMAIL_USERNAME/EMAIL_PASSWORD setup keeps working with no config change. Switching
   providers later is purely an env-var change - no code edits. */
const smtpPort = Number(process.env.SMTP_PORT) || 587;
const emailTransporter = nodemailer.createTransport(
    process.env.SMTP_HOST
        ? {
            host: process.env.SMTP_HOST,
            port: smtpPort,
            secure: smtpPort === 465, //465 = implicit TLS; 587/2525 = STARTTLS (upgraded after connect)
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        }
        : {
            service: "gmail",
            auth: { user: process.env.EMAIL_USERNAME, pass: process.env.EMAIL_PASSWORD },
        }
);

/* Address the reset email is sent from. Prefer an explicit EMAIL_FROM (e.g. a verified
   "no-reply@yourdomain.com"); otherwise fall back to the authenticated SMTP/Gmail user. */
const EMAIL_FROM = process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USERNAME;

//Store a sha256 hash of tokens in DB so a DB breach can't be used to hijack sessions
const hashToken = (raw) => crypto.createHash("sha256").update(raw).digest("hex");

const signAccessToken = (user) => jwt.sign(
    { userID: user._id, email: user.email },
    process.env.JWT_SECRET, { expiresIn: "15m" }
);

//Creates a new refresh token: raw token goes to cookie, hash goes to DB
const rotateRefreshToken = async (user) => {
    const raw = crypto.randomBytes(64).toString("hex");
    user.refreshToken = hashToken(raw);
    user.refreshTokenExpiry = new Date(Date.now() + REFRESH_TTL);
    await user.save();
    return raw;
};

const setRefreshCookie = (res, token) =>
    res.cookie("refreshToken", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
        maxAge: REFRESH_TTL,
    });

export const login = async(req, res) => {
    try {
        const { password } = req.body;
        const email = req.body.email?.toLowerCase().trim();
        if (!password || typeof password !== "string" || password.length < 8 || password.length > 128) {
            return res.status(400).json({ success: false, message: "Invalid credentials" });
        }
        const user = await User.findOne({ email }).select("+password");
        //No password means an OAuth-only account (e.g. Google) - steer them to that sign-in method
        if (!user || !user.password) {
            return res.status(400).json({ success: false, message: "Invalid credentials" });
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(400).json({ success: false, message: "Invalid credentials" });
        }

        const accessToken = signAccessToken(user);
        const refreshToken = await rotateRefreshToken(user);
        setRefreshCookie(res, refreshToken);

        return res.json({
            success: true,
            accessToken,
            user: { name: user.name, email: user.email },
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Login Failure" });
    }
};

/* Finds an existing account by provider id, or by verified email so a prior password/other-provider
   account links to this provider (same verified email = same account) instead of duplicating. Creates
   a new account when neither matches. providerField is "googleId" | "facebookId". */
const upsertOAuthUser = async ({ email, name, providerField, providerId }) => {
    let user = await User.findOne({ $or: [{ [providerField]: providerId }, { email }] });
    if (!user) {
        user = await User.create({ email, name, [providerField]: providerId });
    } else if (!user[providerField]) {
        user[providerField] = providerId;
        await user.save();
    }
    return user;
};

//Issues our access token + refresh cookie and returns the standard auth response (same as password login)
const finishOAuthLogin = async (res, user) => {
    const accessToken = signAccessToken(user);
    const refreshToken = await rotateRefreshToken(user);
    setRefreshCookie(res, refreshToken);
    return res.json({ success: true, accessToken, user: { name: user.name, email: user.email } });
};

/* Resolves a Google-verified profile from either an ID token (credential, official-button flow) or an
   access token (custom-button flow). For the access token, tokeninfo proves it was issued to OUR client
   (audience check, the defence against token substitution) and userinfo supplies the profile. Throws on
   any verification failure. */
const resolveGoogleProfile = async ({ credential, accessToken }) => {
    if (credential) {
        const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
        const p = ticket.getPayload();
        return { email: p.email, emailVerified: p.email_verified, providerId: p.sub, name: p.name };
    }
    const tokenInfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
    if (!tokenInfoRes.ok) throw new Error("tokeninfo rejected the access token");
    const tokenInfo = await tokenInfoRes.json();
    if (tokenInfo.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error("access token audience mismatch");
    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!userInfoRes.ok) throw new Error("userinfo rejected the access token");
    const profile = await userInfoRes.json();
    return { email: profile.email, emailVerified: profile.email_verified, providerId: profile.sub, name: profile.name };
};

//Sign in with Google. Accepts an ID token (credential) or an access token; verifies it, then issues our
//own access token + refresh cookie - identical to a password login from the client's perspective.
export const googleLogin = async (req, res) => {
    try {
        const { credential, access_token: accessToken } = req.body;
        const hasCredential = credential && typeof credential === "string";
        const hasAccessToken = accessToken && typeof accessToken === "string";
        if (!hasCredential && !hasAccessToken) {
            return res.status(400).json({ success: false, message: "Missing Google credential" });
        }
        if (!process.env.GOOGLE_CLIENT_ID) {
            console.error("GOOGLE_CLIENT_ID is not set - cannot verify Google sign-in");
            return res.status(500).json({ success: false, message: "Google sign-in is not configured" });
        }

        let profile;
        try {
            profile = await resolveGoogleProfile({ credential, accessToken });
        } catch {
            return res.status(401).json({ success: false, message: "Invalid Google credential" });
        }

        //Only trust the email when Google says it's verified, so we never link/create against an
        //address the user hasn't proven they own.
        if (!profile?.email || !profile.emailVerified) {
            return res.status(401).json({ success: false, message: "Google account email is not verified" });
        }
        const email = profile.email.toLowerCase().trim();
        const name = profile.name?.trim() || email.split("@")[0];
        const user = await upsertOAuthUser({ email, name, providerField: "googleId", providerId: profile.providerId });
        return await finishOAuthLogin(res, user);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Google sign-in failure" });
    }
};

//Sign in with Facebook. The frontend sends a Facebook user access token; we confirm it was issued to our
//app (debug_token) and read the profile (Graph /me), then issue our own session.
export const facebookLogin = async (req, res) => {
    try {
        const { access_token: accessToken } = req.body;
        if (!accessToken || typeof accessToken !== "string") {
            return res.status(400).json({ success: false, message: "Missing Facebook access token" });
        }
        if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
            console.error("FACEBOOK_APP_ID/FACEBOOK_APP_SECRET not set - cannot verify Facebook sign-in");
            return res.status(500).json({ success: false, message: "Facebook sign-in is not configured" });
        }

        let profile;
        try {
            //debug_token (called with our app token) confirms the token is valid AND issued to our app
            const appToken = `${process.env.FACEBOOK_APP_ID}|${process.env.FACEBOOK_APP_SECRET}`;
            const debugRes = await fetch(`https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`);
            const debug = await debugRes.json();
            if (!debug?.data?.is_valid || String(debug.data.app_id) !== String(process.env.FACEBOOK_APP_ID)) {
                throw new Error("invalid or foreign Facebook token");
            }
            const meRes = await fetch(`https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(accessToken)}`);
            profile = await meRes.json();
            if (!meRes.ok || !profile?.id) throw new Error("Graph /me failed");
        } catch {
            return res.status(401).json({ success: false, message: "Invalid Facebook token" });
        }

        //Facebook only returns an email when the user granted it and has one on file. Without it we can't
        //safely link/create the account, so steer them to another method.
        if (!profile.email) {
            return res.status(401).json({ success: false, message: "Facebook didn't share an email. Please use another sign-in method." });
        }
        const email = profile.email.toLowerCase().trim();
        const name = profile.name?.trim() || email.split("@")[0];
        const user = await upsertOAuthUser({ email, name, providerField: "facebookId", providerId: profile.id });
        return await finishOAuthLogin(res, user);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Facebook sign-in failure" });
    }
};

export const register = async(req, res) => {
    const { name, password } = req.body;
    const email = req.body.email?.toLowerCase().trim();
    if (!name || !email || !password) {
        return res.status(400).json({ success: false, message: "All fields are required" });
    }
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return res.status(400).json({ success: false, message: "Password must be 8-128 characters" });
    }
    try {
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ success: false, message: "Email is already in use" });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            name,
            email,
            password: hashedPassword,
        });

        return res.status(201).json({
            success: true,
            user: { id: user._id, name: user.name, email: user.email },
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Register Failure" });
    }
};

export const requestResetPassword = async(req, res) => {
    const email = req.body.email?.toLowerCase().trim();
    try {
        const user = await User.findOne({ email });
        //Return 200 even when email not found to prevent user enumeration
        if (!user) return res.status(200).json({ message: "Password reset email sent." });

        //Raw token goes in email link; hash goes in DB so a breach can't be used to reset accounts
        const rawToken = crypto.randomBytes(32).toString("hex");
        user.resetToken = hashToken(rawToken);
        user.resetTokenExpiry = new Date(Date.now() + 3600000);

        try {
            await user.save();
            await emailTransporter.sendMail({
                from: EMAIL_FROM,
                to: email,
                subject: "Password Reset Request",
                html: `<p>Click <a href="${FRONTEND_BASE_URL}/reset-password/${rawToken}">here</a> to reset your password. Link expires in 1 hour.</p>`
            });
        } catch (emailErr) {
            //Roll back token so the user can retry immediately without waiting an hour
            user.resetToken = null;
            user.resetTokenExpiry = null;
            await user.save();
            throw emailErr;
        }

        return res.status(200).json({ message: "Password reset email sent." });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Password reset failure" });
    }
};

export const confirmResetPassword = async (req, res) => {
    const { token, newPassword } = req.body;
    if (!token || typeof token !== "string") {
        return res.status(400).json({ success: false, message: "Token is required" });
    }
    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({ success: false, message: "Password must be 8-128 characters" });
    }

    try {
        const user = await User.findOne({
            resetToken: hashToken(token),
            resetTokenExpiry: { $gt: Date.now() },
        }).select("+resetToken +resetTokenExpiry");
        if (!user) return res.status(400).json({ success: false, message: "Invalid or expired reset token" });

        const hashed = await bcrypt.hash(newPassword, 12);

        user.password = hashed;
        user.resetToken = null;
        user.resetTokenExpiry = null;
        //Invalidate all active sessions so an attacker who triggered the reset can't stay logged in
        user.refreshToken = null;
        user.refreshTokenExpiry = null;
        await user.save();

        return res.json({ success: true, message: "Password updated" });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Reset Password Failure" });
    }
};

//refreshToken: stored in DB so it can be invalidated server side, keeps JWT TTL short without kicking the user out
export const refresh = async (req, res) => {
    try {
        const { refreshToken } = req.cookies;
        if (!refreshToken) return res.status(401).json({ message: "No refresh token" });

        const user = await User.findOne({
            refreshToken: hashToken(refreshToken),
            refreshTokenExpiry: { $gt: Date.now() },
        }).select("+refreshToken +refreshTokenExpiry");
        if (!user) return res.status(401).json({ message: "Invalid or expired refresh token" });

        const accessToken = signAccessToken(user);
        const newRefreshToken = await rotateRefreshToken(user);
        setRefreshCookie(res, newRefreshToken);

        return res.json({ accessToken });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Refresh failure" });
    }
};

export const logout = async (req, res) => {
    try {
        const { refreshToken } = req.cookies;
        if (refreshToken) {
            await User.updateOne({ refreshToken: hashToken(refreshToken) }, { refreshToken: null, refreshTokenExpiry: null });
        }
        res.clearCookie("refreshToken", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "strict" });
        return res.json({ success: true });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Logout failure" });
    }
};
