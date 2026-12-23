import "../config/env.ts";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { CookieOptions, Request, Response } from "express";
import { FRONTEND_BASE_URL } from "../config/mainConfig.ts";
import Session from "../models/sessionModel.ts";
import User, { type UserDocument } from "../models/userModel.ts";

type SessionRequest = Request<unknown, unknown, Record<string, unknown>>;

const HOUR = 60 * 60 * 1000;
//Longer than any game night, and short enough to end before the next one starts
const SESSION_TTL = 12 * HOUR;
//The longest NIST SP 800-63B allows between sign-ins
const REMEMBERED_TTL = 30 * 24 * HOUR;
const SESSION_COOKIE = "sessionToken";

//The live frontend is on another site. Safari drops its cookie without Partitioned, and every browser without SameSite=None.
const crossSite = FRONTEND_BASE_URL.startsWith("https://");
const cookieOptions: CookieOptions = {
    httpOnly: true, secure: crossSite, partitioned: crossSite, sameSite: crossSite ? "none" : "strict",
};

//Stored hashed, so a leaked database cannot be used to hijack sessions
export const hashToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");
const newToken = () => crypto.randomBytes(64).toString("hex");

const signAccessToken = (user: UserDocument) =>
    jwt.sign({ userID: user._id, email: user.email }, process.env.JWT_SECRET ?? "", { expiresIn: "15m" });

function heldBy(req: SessionRequest) {
    const hash = hashToken(String(req.cookies[SESSION_COOKIE] ?? ""));
    return { hash, filter: { $or: [{ tokenHash: hash }, { previousTokenHash: hash }] } };
}

//Without an end date the browser drops the cookie when it closes
const setSessionCookie = (res: Response, token: string, { remembered, expiresAt }: { remembered: boolean; expiresAt: Date }) =>
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, ...(remembered && { expires: expiresAt }) });

export async function answerSignedIn(req: SessionRequest, res: Response, user: UserDocument) {
    await Session.deleteOne(heldBy(req).filter);
    const token = newToken();
    const remembered = req.body.remember === true;
    const expiresAt = new Date(Date.now() + (remembered ? REMEMBERED_TTL : SESSION_TTL));
    await Session.create({ user: user._id, tokenHash: hashToken(token), remembered, expiresAt });
    setSessionCookie(res, token, { remembered, expiresAt });
    return res.json({ success: true, accessToken: signAccessToken(user), user: { name: user.name, email: user.email } });
}

export async function renewSession(req: SessionRequest, res: Response): Promise<string | null> {
    const { hash, filter } = heldBy(req);
    const session = await Session.findOne({ ...filter, expiresAt: { $gt: new Date() } });
    const user = session && await User.findById(session.user);
    if (!user) return null;

    const token = newToken();
    const replaced = await Session.updateOne(
        { _id: session._id, tokenHash: hash },
        { tokenHash: hashToken(token), previousTokenHash: hash },
    );
    //Another tab replaced it first, and its reply carries the new cookie
    if (replaced.modifiedCount === 1) setSessionCookie(res, token, session);
    return signAccessToken(user);
}

export async function endSession(req: SessionRequest, res: Response) {
    await Session.deleteOne(heldBy(req).filter);
    res.clearCookie(SESSION_COOKIE, cookieOptions);
}

export const endEverySession = (user: UserDocument) => Session.deleteMany({ user: user._id });
