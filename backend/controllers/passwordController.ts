import crypto from "node:crypto";
import type { RequestHandler } from "express";
import User from "../models/userModel.ts";
import { sendResetEmail } from "../services/resetEmail.ts";
import { hashToken } from "../services/session.ts";
import { hashPassword, isAcceptablePassword, normaliseEmail, PASSWORD_RULE } from "../utility/credentials.ts";

const RESET_TTL = 60 * 60 * 1000;

type Body = Record<string, unknown>;

export const requestResetPassword: RequestHandler<unknown, unknown, Body> = async (req, res) => {
    try {
        const email = normaliseEmail(req.body.email);
        const user = await User.findOne({ email });
        //The same answer either way, so nobody can find out which emails have accounts
        if (!user) return res.status(200).json({ message: "Password reset email sent." });

        const token = crypto.randomBytes(32).toString("hex");
        user.resetToken = hashToken(token);
        user.resetTokenExpiry = new Date(Date.now() + RESET_TTL);
        try {
            await user.save();
            await sendResetEmail(email, token);
        } catch (emailErr) {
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

export const confirmResetPassword: RequestHandler<unknown, unknown, Body> = async (req, res) => {
    const { token, newPassword } = req.body;
    if (!token || typeof token !== "string") {
        return res.status(400).json({ success: false, message: "Token is required" });
    }
    if (!isAcceptablePassword(newPassword)) {
        return res.status(400).json({ success: false, message: PASSWORD_RULE });
    }

    try {
        const user = await User.findOne({
            resetToken: hashToken(token),
            resetTokenExpiry: { $gt: new Date() },
        }).select("+resetToken +resetTokenExpiry");
        if (!user) return res.status(400).json({ success: false, message: "Invalid or expired reset token" });

        user.password = await hashPassword(newPassword);
        user.resetToken = null;
        user.resetTokenExpiry = null;
        //Signed out everywhere, so whoever caused the reset cannot stay in
        user.refreshToken = null;
        user.refreshTokenExpiry = null;
        await user.save();
        return res.json({ success: true, message: "Password updated" });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Reset Password Failure" });
    }
};
