import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";

const BASE = `${BACKEND_BASE_URL}/plans`;

/*
    Mirror of the recorder's own cap (frontend/src/store/planRecorderStore.js, and held again on the
    server), which refuses past it either way. This copy only drives what the page says about a
    recording that may have been trimmed.
*/
export const MAX_TAKES = 400;

/*
    A refusal from plan mode is a list rather than a sentence, because an author fixing one problem at
    a time is an author making four round trips. So the error carries the list where there is one, and
    every caller here is expected to show it whole.
*/
async function parseError(res, fallback) {
    const body = await res.json().catch(() => ({}));
    const error = new Error(body.message || fallback);
    error.problems = Array.isArray(body.problems) ? body.problems : [];
    return error;
}

async function post(path, body, fallback) {
    const res = await apiFetch(`${BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, fallback);
    return res.json();
}

//Everything a line may legally carry for one character, in the state the line would fire in
export const fetchPlanOptions = (characterId, state = {}) =>
    post("/options", { characterId, state }, "Failed to load what this character can do.");

//A played fight, drafted into a list. The takes are this character's; the rest of the fight is not.
export const draftFromFight = (characterId, takes) =>
    post("/draft", { characterId, takes }, "Failed to draft a plan from that fight.");

export const runScenario = (scenario, { scenarioId = null, keepRun = null } = {}) =>
    post("/run", scenarioId ? { scenarioId, keepRun } : { scenario, keepRun }, "Failed to run the scenario.");

export const replayScenario = (scenario, takes) =>
    post("/replay", { scenario, takes }, "Failed to replay the recording.");

export async function listScenarios() {
    const res = await apiFetch(`${BASE}/scenarios`);
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to load your scenarios.");
    return res.json();
}

export async function loadScenario(id) {
    const res = await apiFetch(`${BASE}/scenarios/${id}`);
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to load that scenario.");
    return res.json();
}

export const createScenario = (scenario, notes = "") =>
    post("/scenarios", { data: scenario, notes }, "Failed to save the scenario.");

export async function updateScenario(id, scenario, notes = "") {
    const res = await apiFetch(`${BASE}/scenarios/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: scenario, notes }),
    });
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to save the scenario.");
    return res.json();
}

export async function deleteScenario(id) {
    const res = await apiFetch(`${BASE}/scenarios/${id}`, { method: "DELETE" });
    if (!res) throw new Error("Session expired - please refresh the page.");
    if (!res.ok) throw await parseError(res, "Failed to delete that scenario.");
    return true;
}
