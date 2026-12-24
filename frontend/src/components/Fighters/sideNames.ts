import type { Side } from "../../../../backend/types/condition.ts";

export const SIDE_NAMES: Record<Side, { one: string; many: string; color: string }> = {
    hero: { one: "hero", many: "Heroes", color: "success" },
    foe: { one: "enemy", many: "Enemies", color: "danger" },
};
