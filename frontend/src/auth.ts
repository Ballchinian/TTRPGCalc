import { BACKEND_BASE_URL } from "./config";

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;

export function setToken(token: string | null) {
    accessToken = token;
}

export function getUserID(): string | null {
    if (!accessToken) return null;
    try { return JSON.parse(atob(accessToken.split(".")[1] ?? "")).userID ?? null; }
    catch { return null; }
}

async function requestToken(): Promise<string | null> {
    try {
        const res = await fetch(`${BACKEND_BASE_URL}/auth/refresh`, { method: "POST", credentials: "include" });
        if (!res.ok) return null;
        accessToken = (await res.json()).accessToken;
        return accessToken;
    } catch {
        return null;
    } finally {
        refreshing = null;
    }
}

//Requests that fail together share one refresh
export function refreshAccessToken() {
    refreshing ??= requestToken();
    return refreshing;
}

export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response | undefined> {
    const request = (token: string | null) => fetch(url, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${token}` },
        credentials: "include",
    });

    const res = await request(accessToken);
    if (res.status !== 401) return res;

    const token = await refreshAccessToken();
    const retried = token ? await request(token) : res;
    if (retried.status !== 401) return retried;
    window.location.href = "/sign-in";
}

export async function logout() {
    try {
        await fetch(`${BACKEND_BASE_URL}/auth/logout`, { method: "POST", credentials: "include" });
    } catch { /* the local token is dropped either way */ }
    accessToken = null;
}
