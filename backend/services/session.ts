import "../config/env.ts";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { CookieOptions, Response } from "express";
import User, { type UserDocument } from "../models/userModel.ts";

const REFRESH_TTL = 7 * 24 * 60 * 60 * 1000;
const REFRESH_COOKIE = "refreshToken";

//The frontend is on another site in production, and a cross-site cookie has to be secure
const cookieOptions = (): CookieOptions => {
    const live = process.env.NODE_ENV === "production";
    return { httpOnly: true, secure: live, sameSite: live ? "none" : "strict" };
};

//Tokens are stored hashed, so a leaked database cannot be used to hijack sessions
export const hashToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

//Replaces the refresh token on every use and returns a new access token
export async function renewSession(res: Response, user: UserDocument): Promise<string> {
    const accessToken = jwt.sign({ userID: user._id, email: user.email }, process.env.JWT_SECRET ?? "", { expiresIn: "15m" });
    const refreshToken = crypto.randomBytes(64).toString("hex");
    user.refreshToken = hashToken(refreshToken);
    user.refreshTokenExpiry = new Date(Date.now() + REFRESH_TTL);
    await user.save();
    res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions(), maxAge: REFRESH_TTL });
    return accessToken;
}

//Every way of signing in answers with this
export async function answerSignedIn(res: Response, user: UserDocument) {
    const accessToken = await renewSession(res, user);
    return res.json({ success: true, accessToken, user: { name: user.name, email: user.email } });
}

export async function endSession(res: Response, refreshToken: string | undefined) {
    if (refreshToken) {
        await User.updateOne({ refreshToken: hashToken(refreshToken) }, { refreshToken: null, refreshTokenExpiry: null });
    }
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
}
