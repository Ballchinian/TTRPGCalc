import bcrypt from "bcryptjs";
import type { RequestHandler } from "express";
import User from "../models/userModel.ts";
import { answerSignedIn, endSession, hashToken, renewSession } from "../services/session.ts";
import { hashPassword, isAcceptablePassword, normaliseEmail, PASSWORD_RULE } from "../utility/credentials.ts";

type Body = Record<string, unknown>;

export const login: RequestHandler<unknown, unknown, Body> = async (req, res) => {
    try {
        const { email, password } = req.body;
        const refuse = () => res.status(400).json({ success: false, message: "Invalid credentials" });
        if (!isAcceptablePassword(password)) return refuse();

        const user = await User.findOne({ email: normaliseEmail(email) }).select("+password");
        //An account made through Google or Facebook has no password
        if (!user?.password || !await bcrypt.compare(password, user.password)) return refuse();
        return await answerSignedIn(res, user);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Login Failure" });
    }
};

export const register: RequestHandler<unknown, unknown, Body> = async (req, res) => {
    const { name, password } = req.body;
    const email = normaliseEmail(req.body.email);
    if (!name || typeof name !== "string" || !email || !password) {
        return res.status(400).json({ success: false, message: "All fields are required" });
    }
    if (!isAcceptablePassword(password)) {
        return res.status(400).json({ success: false, message: PASSWORD_RULE });
    }
    try {
        if (await User.findOne({ email })) {
            return res.status(400).json({ success: false, message: "Email is already in use" });
        }
        const user = await User.create({ name, email, password: await hashPassword(password) });
        return res.status(201).json({ success: true, user: { id: user._id, name: user.name, email: user.email } });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Register Failure" });
    }
};

export const refresh: RequestHandler = async (req, res) => {
    try {
        const { refreshToken } = req.cookies;
        if (!refreshToken) return res.status(401).json({ message: "No refresh token" });

        const user = await User.findOne({
            refreshToken: hashToken(String(refreshToken)),
            refreshTokenExpiry: { $gt: new Date() },
        }).select("+refreshToken +refreshTokenExpiry");
        if (!user) return res.status(401).json({ message: "Invalid or expired refresh token" });
        return res.json({ accessToken: await renewSession(res, user) });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Refresh failure" });
    }
};

export const logout: RequestHandler = async (req, res) => {
    try {
        await endSession(res, req.cookies.refreshToken);
        return res.json({ success: true });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Logout failure" });
    }
};
