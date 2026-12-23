import { BACKEND_BASE_URL } from "../../config";

export async function postAuth(path, body, options = {}) {
    const res = await fetch(`${BACKEND_BASE_URL}/auth${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...options,
    });
    return { ok: res.ok, data: await res.json() };
}

//The refresh cookie is only stored when the request sends credentials
export const signInWith = (path, body) => postAuth(path, body, { credentials: "include" });
