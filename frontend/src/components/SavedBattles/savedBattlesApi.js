import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";

const BASE = `${BACKEND_BASE_URL}/saved-battles`;

//Mirror of the backend's MAX_SAVED_BATTLES (savedBattleController.js), which rejects a save past the
//cap regardless. This copy only drives what the UI says about remaining slots.
export const MAX_SAVED_BATTLES = 30;

//Mirrors the model's tag cap; the backend truncates past it either way
export const MAX_TAGS = 10;

//Splits a comma separated tag box into the array the API takes. Cleaning (case, duplicates, length)
//is the backend's job, so this only has to break the string up.
export const parseTags = (input) => (input ?? "").split(",").map(t => t.trim()).filter(Boolean);

async function parseError(res, fallback) {
    const body = await res.json().catch(() => ({}));
    return new Error(body.message || fallback);
}

export async function listSavedBattles() {
    const res = await apiFetch(BASE);
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to load saved battles.");
    return res.json();
}

export async function getSavedBattle(id) {
    const res = await apiFetch(`${BASE}/${id}`);
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to load that battle.");
    return res.json();
}

export async function createSavedBattle(name, data, { notes = "", tags = [] } = {}) {
    const res = await apiFetch(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, data, notes, tags }),
    });
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to save the battle.");
    return res.json();
}

//Every field is optional: send only what changed, so editing a battle's notes leaves its recorded
//fight untouched rather than rewriting the blob with whatever the caller happened to hold.
export async function updateSavedBattle(id, { name, data, notes, tags }) {
    const res = await apiFetch(`${BASE}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, data, notes, tags }),
    });
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to update the battle.");
    return res.json();
}

export async function deleteSavedBattle(id) {
    const res = await apiFetch(`${BASE}/${id}`, { method: "DELETE" });
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to delete the battle.");
    return res.json();
}
