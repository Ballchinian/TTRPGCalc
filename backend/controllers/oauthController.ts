import type { RequestHandler, Response } from "express";
import User, { type ProviderField } from "../models/userModel.ts";
import { answerSignedIn } from "../services/session.ts";
import {
    facebookProfile, googleProfileFromAccessToken, googleProfileFromIdToken, type OAuthProfile,
} from "../services/oauthProfiles.ts";
import { normaliseEmail } from "../utility/credentials.ts";

type Body = Record<string, unknown>;

const textOf = (value: unknown) => (typeof value === "string" ? value : "");
const refuse = (res: Response, status: number, message: string) => res.status(status).json({ success: false, message });

//The same email is the same account, whichever way it was first made
async function findOrLinkUser(providerField: ProviderField, profile: OAuthProfile) {
    const email = normaliseEmail(profile.email);
    const link = { [providerField]: profile.providerId };
    const user = await User.findOne({ $or: [link, { email }] });
    if (!user) return User.create({ email, name: profile.name?.trim() || email.split("@")[0], ...link });
    if (!user[providerField]) {
        user[providerField] = profile.providerId;
        await user.save();
    }
    return user;
}

//Takes the ID token of Google's own button, or the access token of a custom one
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
        return await answerSignedIn(req, res, await findOrLinkUser("googleId", profile));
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
        //Facebook leaves the email out unless it was granted, and without one no account can be matched safely
        if (!profile.email) return refuse(res, 401, "Facebook didn't share an email. Please use another sign-in method.");
        return await answerSignedIn(req, res, await findOrLinkUser("facebookId", profile));
    } catch (err) {
        console.error(err);
        return refuse(res, 500, "Facebook sign-in failure");
    }
};
