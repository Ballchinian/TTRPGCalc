import type { Bonuses } from "../../../backend/modules/resolveActionHelper/statResolution.ts";

export interface Arsenal {
    selectedWeapons?: string[];
    selectedSpells?: string[];
    offensiveBonuses?: Bonuses;
    defensiveBonuses?: Bonuses;
}

export type BattleSession = Record<string, Arsenal | undefined>;

const KEY = "battleSession";

export function readBattleSession(): BattleSession {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); }
    catch (err) {
        console.warn("Failed to parse battleSession:", err);
        return {};
    }
}

export function writeBattleSession(session: BattleSession) {
    try { localStorage.setItem(KEY, JSON.stringify(session)); }
    catch { /* storage full or blocked */ }
}

export function forgetCharacterSession(characterID: string) {
    const session = readBattleSession();
    delete session[characterID];
    writeBattleSession(session);
}
