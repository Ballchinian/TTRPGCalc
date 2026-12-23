import { apiFetch } from "../../auth";
import { BACKEND_BASE_URL } from "../../config";
import { parseFoundry } from "../../utils/foundryImport";
import { parsePathbuilder } from "../../utils/pathbuilderImport";

const CODE = /^\d{4,8}$/;
const FALLBACK = "Import failed. Try pasting the exported JSON instead.";

//pathbuilder2e.com sends no CORS headers, so the server fetches the export
export async function readCode(code) {
    if (!CODE.test(code.trim())) throw new Error("Enter the numeric code Pathbuilder shows after 'Export to JSON'.");
    const res = await apiFetch(`${BACKEND_BASE_URL}/import/pathbuilder/${code.trim()}`, { method: "GET" });
    if (!res) throw new Error("Session expired. Please refresh.");
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || FALLBACK);
    }
    return parsePathbuilder(await res.json());
}

function parseJson(text) {
    if (!text.trim()) throw new Error("Paste the exported JSON, or choose a .json file.");
    try { return JSON.parse(text); }
    catch { throw new Error("That isn't valid JSON. Copy the full export and try again."); }
}

export function readText(text, { source, martialRank }) {
    const data = parseJson(text);
    return source === "foundry" ? parseFoundry(data, { martialRank }) : parsePathbuilder(data);
}
