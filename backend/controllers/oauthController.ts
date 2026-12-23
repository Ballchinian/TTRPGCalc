import type { Request, RequestHandler, Response } from "express";
import User, { type ProviderField } from "../models/userModel.ts";
import { answerSignedIn } from "../services/session.ts";
import {
    facebookProfile, googleProfileFromAccessToken, googleProfileFromIdToken, type OAuthProfile,
} from "../services/oauthProfiles.ts";
import { isPasswordOf, normaliseEmail } from "../utility/credentials.ts";

type Body = Record<string, unknown>;

const textOf = (value: unknown) => (typeof value === "string" ? value : "");
const refuse = (res: Response, status: number, message: string) => res.status(status).json({ success: false, message });

async function signInWithProfile(req: Request<unknown, unknown, Body>, res: Response, providerField: ProviderField, profile: OAuthProfile) {
    const login = { [providerField]: profile.providerId };
    const joined = await User.findOne(login);
    if (joined) return answerSignedIn(req, res, joined);

    const email = normaliseEmail(profile.email);
    const user = await User.findOne({ email }).select("+password");
    if (!user) {
        const name = profile.name?.trim() || email.split("@")[0];
        return answerSignedIn(req, res, await User.create({ email, name, ...login }));
    }
    //Registering never proves the email, so the password may belong to someone waiting for its real owner
    if (user.password && !await isPasswordOf(user, req.body.password)) {
        const message = req.body.password ? "Incorrect password" : "This email already has an account with a password";
        return res.status(409).json({ success: false, needsPassword: true, message });
    }
    user[providerField] = profile.providerId;
    await user.save();
    return answerSignedIn(req, res, user);
}

export const googleLogin: RequestHandler<unknown, unknown, Body> = async (req, res) => {
    try {
        const credential = textOf(req.body.credential);
        const accessToken = textOf(req.body.access_token);
        if (!credential && !accessToken) return refuse(res, 400, "Missing Google credential");
        if (!process.env.GOOGLE_CLIENT_ID) {
            console.error("GOOGLE_CLIENT_ID is not set - cannot verify Google sign-in");
            return refuse(res, 500, "Google sign-in is not configured");
        }

        let profile: OAuthProfile;
        try {
            profile = await (credential ? googleProfileFromIdToken(credential) : googleProfileFromAccessToken(accessToken));
        } catch {
            return refuse(res, 401, "Invalid Google credential");
        }
        //An unverified email could link this sign-in to an account its owner never proved is theirs
        if (!profile.email || !profile.emailVerified) return refuse(res, 401, "Google account email is not verified");
        return await signInWithProfile(req, res, "googleId", profile);
    } catch (err) {
        console.error(err);
        return refuse(res, 500, "Google sign-in failure");
    }
};

export const facebookLogin: RequestHandler<unknown, unknown, Body> = async (req, res) => {
    try {
        const accessToken = textOf(req.body.access_token);
        if (!accessToken) return refuse(res, 400, "Missing Facebook access token");
        if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
            console.error("FACEBOOK_APP_ID/FACEBOOK_APP_SECRET not set - cannot verify Facebook sign-in");
            return refuse(res, 500, "Facebook sign-in is not configured");
        }

        let profile: OAuthProfile;
        try {
            profile = await facebookProfile(accessToken);
        } catch {
            return refuse(res, 401, "Invalid Facebook token");
        }
        //Facebook leaves the email out unless the user granted it
        if (!profile.email) return refuse(res, 401, "Facebook didn't share an email. Please use another sign-in method.");
        return await signInWithProfile(req, res, "facebookId", profile);
    } catch (err) {
        console.error(err);
        return refuse(res, 500, "Facebook sign-in failure");
    }
};
