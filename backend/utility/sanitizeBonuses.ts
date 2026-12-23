import type { Bonuses } from "../modules/resolveActionHelper/statResolution.ts";

const BONUS_MAX = 200;

interface NestedBonuses {
    [name: string]: number | NestedBonuses;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

function clampLeaves(raw: unknown): NestedBonuses {
    const result: NestedBonuses = {};
    if (!raw || typeof raw !== "object") return result;
    for (const [key, value] of Object.entries(raw)) {
        if (typeof value === "number" && Number.isFinite(value)) {
            result[key] = Math.max(-BONUS_MAX, Math.min(BONUS_MAX, value));
        } else if (isRecord(value)) {
            const nested = clampLeaves(value);
            if (Object.keys(nested).length) result[key] = nested;
        }
    }
    return result;
}

//Keeps only finite numbers, however deep, and holds each one to a sane size
export const sanitizeBonuses = (raw: unknown) => clampLeaves(raw) as Bonuses;

export const sanitizeBonusesByCharacter = (raw: unknown): Record<string, Bonuses> =>
    (isRecord(raw) ? Object.fromEntries(Object.entries(raw).map(([id, bonuses]) => [id, sanitizeBonuses(bonuses)])) : {});
