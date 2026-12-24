import { useSyncExternalStore } from "react";
import type { Bonuses } from "../../../backend/modules/resolveActionHelper/statResolution.ts";

export interface Arsenal {
    selectedWeapons?: string[];
    selectedSpells?: string[];
    offensiveBonuses?: Bonuses;
    defensiveBonuses?: Bonuses;
}

export type BattleSession = Record<string, Arsenal | undefined>;

const KEY = "battleSession";
const listeners = new Set<() => void>();
let last: { stored: string; session: BattleSession } = { stored: "{}", session: {} };

function parse(stored: string): BattleSession {
    try { return JSON.parse(stored); }
    catch (err) {
        console.warn("Failed to parse battleSession:", err);
        return {};
    }
}

//The same object until something is written, as useSyncExternalStore needs
export function readBattleSession(): Readonly<BattleSession> {
    const stored = localStorage.getItem(KEY) || "{}";
    if (stored !== last.stored) last = { stored, session: parse(stored) };
    return last.session;
}

export function writeBattleSession(session: BattleSession) {
    try { localStorage.setItem(KEY, JSON.stringify(session)); }
    catch { /* storage full or blocked */ }
    listeners.forEach(tell => tell());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export const useBattleSession = () => useSyncExternalStore(subscribe, readBattleSession);

export function forgetCharacterSession(characterID: string) {
    const { [characterID]: _forgotten, ...others } = readBattleSession();
    writeBattleSession(others);
}
