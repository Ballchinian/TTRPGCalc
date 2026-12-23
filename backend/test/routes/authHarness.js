import crypto from "node:crypto";
import { mock } from "node:test";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express from "express";
import { installFakeDatabase } from "./fakeDatabase.js";

export const START = new Date("2026-01-10T19:00:00Z");

Object.assign(process.env, {
    JWT_SECRET: "test-secret",
    GOOGLE_CLIENT_ID: "test-google-app",
    FACEBOOK_APP_ID: "test-facebook-app",
    FACEBOOK_APP_SECRET: "test-facebook-secret",
    FRONTEND_BASE_URL: "https://site.example",
});

const database = installFakeDatabase();
const { default: User } = await import("../../models/userModel.ts");
const { default: authRoutes } = await import("../../routes/authRoutes.ts");
const { tokenVerification } = await import("../../middleware/tokenVerification.ts");

const PROFILES = {
    google: { sub: "google-1", email: "social@example.com", email_verified: true, name: "Social" },
    facebook: { id: "facebook-1", email: "social@example.com", name: "Social" },
};
let profiles = PROFILES;
//Changes who a provider says is signing in, until forgetEverything
export const changeProfile = (provider, changes) => {
    profiles = { ...profiles, [provider]: { ...profiles[provider], ...changes } };
};

const PROVIDER_ANSWERS = {
    "oauth2.googleapis.com/tokeninfo": () => ({ aud: process.env.GOOGLE_CLIENT_ID }),
    "www.googleapis.com/oauth2/v3/userinfo": () => profiles.google,
    "graph.facebook.com/debug_token": () => ({ data: { is_valid: true, app_id: process.env.FACEBOOK_APP_ID } }),
    "graph.facebook.com/me": () => profiles.facebook,
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
    const { host, pathname } = new URL(url);
    const answer = PROVIDER_ANSWERS[host + pathname];
    return answer ? Response.json(answer()) : realFetch(url, options);
};

export async function startServer() {
    mock.timers.enable({ apis: ["Date"], now: START });
    const app = express();
    app.set("trust proxy", 1);
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/auth", authRoutes);
    app.get("/api/private", tokenVerification, (req, res) => res.json({ userID: req.userID }));
    const server = await new Promise(resolve => { const started = app.listen(0, () => resolve(started)); });
    const close = () => {
        server.close();
        mock.timers.reset();
    };
    return { url: `http://localhost:${server.address().port}/api`, close };
}

export const forgetEverything = () => {
    database.clear();
    profiles = PROFILES;
    mock.timers.setTime(START.getTime());
};
export const passTime = (ms) => mock.timers.setTime(Date.now() + ms);

export async function addUser({ password, name = "Test", ...account }) {
    const user = await User.create({ ...account, name, password: password && await bcrypt.hash(password, 4) });
    return String(user._id);
}

//Puts a reset token on the account, as the emailed link would carry
export async function resetTokenFor(email) {
    const token = crypto.randomBytes(32).toString("hex");
    const resetToken = crypto.createHash("sha256").update(token).digest("hex");
    await User.updateOne({ email }, { resetToken, resetTokenExpiry: new Date(Date.now() + 60 * 60 * 1000) });
    return token;
}

function parseCookie(header) {
    const [pair, ...settings] = header.split("; ");
    const [name, value] = pair.split("=");
    const attributes = Object.fromEntries(settings.map(one => {
        const [key, setting = true] = one.split("=");
        return [key.toLowerCase(), setting];
    }));
    return { name, value, attributes };
}

//Max-Age counts from when the cookie arrived, and wins over Expires
function endOf({ attributes }) {
    if (attributes["max-age"]) return Date.now() + Number(attributes["max-age"]) * 1000;
    return attributes.expires ? new Date(attributes.expires).getTime() : null;
}

let browsers = 0;

//A browser with its own cookie jar. `cookies` maps a name to { name, value, attributes, endsAt }.
export class Browser {
    constructor(url, cookies = new Map()) {
        this.url = url;
        this.cookies = cookies;
        //Its own address, so tests never share a rate limit
        this.address = `10.0.${Math.floor(browsers / 250)}.${browsers++ % 250}`;
    }

    async send(method, path, { body, token, keepCookies = true } = {}) {
        for (const [name, { endsAt }] of this.cookies) {
            if (endsAt !== null && endsAt <= Date.now()) this.cookies.delete(name);
        }
        const headers = { "Content-Type": "application/json", "X-Forwarded-For": this.address };
        if (this.cookies.size) headers.Cookie = [...this.cookies.values()].map(c => `${c.name}=${c.value}`).join("; ");
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(this.url + path, { method, headers, body: body && JSON.stringify(body) });
        const cookies = res.headers.getSetCookie().map(parseCookie).map(cookie => ({ ...cookie, endsAt: endOf(cookie) }));
        if (keepCookies) for (const cookie of cookies) this.cookies.set(cookie.name, cookie);
        return { status: res.status, body: await res.json(), cookies };
    }

    //keepCookies: false is a reply that never arrived, so the browser holds on to what it had
    post(path, body, options) { return this.send("POST", path, { ...options, body }); }
    get(path, token) { return this.send("GET", path, { token }); }

    //Closing the browser drops every cookie that has no end date
    restart() {
        for (const [name, { endsAt }] of this.cookies) if (endsAt === null) this.cookies.delete(name);
    }

    copy() { return new Browser(this.url, new Map(this.cookies)); }
}
