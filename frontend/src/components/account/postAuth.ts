import { BACKEND_BASE_URL } from "../../config";

interface AuthReply {
    success?: boolean;
    message?: string;
    accessToken?: string;
    needsPassword?: boolean;
}

export async function postAuth(path: string, body: object, options: RequestInit = {}): Promise<{ ok: boolean; data: AuthReply }> {
    const res = await fetch(`${BACKEND_BASE_URL}/auth${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...options,
    });
    return { ok: res.ok, data: await res.json() };
}

//The session cookie is only stored when the request sends credentials
export const signInWith = (path: string, body: object) => postAuth(path, body, { credentials: "include" });
