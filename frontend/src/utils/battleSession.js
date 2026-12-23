//Each character's arsenal and typed-in bonuses, keyed by the saved character's _id
const KEY = "battleSession";

export function readBattleSession() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); }
    catch (err) {
        console.warn("Failed to parse battleSession:", err);
        return {};
    }
}

export function writeBattleSession(session) {
    try { localStorage.setItem(KEY, JSON.stringify(session)); }
    catch { /* storage full or blocked */ }
}

export function forgetCharacterSession(characterID) {
    const session = readBattleSession();
    delete session[characterID];
    writeBattleSession(session);
}
