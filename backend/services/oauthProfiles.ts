import "../config/env.ts";
import { OAuth2Client } from "google-auth-library";

//What a provider vouches for about the person signing in
export interface OAuthProfile {
    providerId: string;
    email?: string;
    emailVerified?: boolean;
    name?: string;
}

interface GoogleUserInfo {
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
}

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const fromGoogle = ({ sub, email, email_verified, name }: GoogleUserInfo): OAuthProfile =>
    ({ providerId: sub, email, emailVerified: email_verified, name });

export async function googleProfileFromIdToken(idToken: string): Promise<OAuthProfile> {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload) throw new Error("ID token carries no profile");
    return fromGoogle(payload);
}

export async function googleProfileFromAccessToken(accessToken: string): Promise<OAuthProfile> {
    //The audience check is what stops a token issued to another app being used here
    const tokenInfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
    if (!tokenInfoRes.ok) throw new Error("tokeninfo rejected the access token");
    const tokenInfo = await tokenInfoRes.json() as { aud?: string };
    if (tokenInfo.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error("access token audience mismatch");

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!userInfoRes.ok) throw new Error("userinfo rejected the access token");
    return fromGoogle(await userInfoRes.json() as GoogleUserInfo);
}

export async function facebookProfile(accessToken: string): Promise<OAuthProfile> {
    //debug_token is what proves the token is valid and was issued to this app
    const appToken = `${process.env.FACEBOOK_APP_ID}|${process.env.FACEBOOK_APP_SECRET}`;
    const debugRes = await fetch(`https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`);
    const debug = await debugRes.json() as { data?: { is_valid?: boolean; app_id?: string | number } } | null;
    if (!debug?.data?.is_valid || String(debug.data.app_id) !== process.env.FACEBOOK_APP_ID) {
        throw new Error("invalid or foreign Facebook token");
    }

    const meRes = await fetch(`https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(accessToken)}`);
    const me = await meRes.json() as { id?: string; name?: string; email?: string } | null;
    if (!meRes.ok || !me?.id) throw new Error("Graph /me failed");
    return { providerId: me.id, email: me.email, name: me.name };
}
