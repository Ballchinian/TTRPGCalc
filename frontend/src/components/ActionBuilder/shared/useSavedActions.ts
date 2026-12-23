import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../../auth";
import { BACKEND_BASE_URL } from "../../../config";
import type { SavedAction } from "../../../store/gameDataStore";
import type { ActionModule } from "../../../../../backend/types/action.ts";

export type ItemCategory = NonNullable<ActionModule["category"]>;

export type ActionPayload = ActionModule & { tradition?: string[] };

async function request(path: string, method?: string, payload?: ActionPayload) {
    const res = await apiFetch(`${BACKEND_BASE_URL}/actions${path}`, {
        method,
        ...(payload && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
    });
    if (!res?.ok) throw new Error(`${method} /actions${path} failed`);
    return res;
}

export const deleteAction = (id: string) => request(`/${id}`, "DELETE");
export const saveAction = (id: string | undefined, payload: ActionPayload) => (id ? request(`/${id}`, "PUT", payload) : request("", "POST", payload));

export function useSavedActions(category: ItemCategory) {
    const [choices, setChoices] = useState<SavedAction[]>([]);
    const refresh = useCallback(async () => {
        try {
            const data = await (await request("")).json();
            setChoices(data[`${category}s`] || []);
        } catch (err) { console.error("Failed to load saved actions:", err); }
    }, [category]);
    useEffect(() => { refresh(); }, [refresh]);
    return { choices, refresh };
}
