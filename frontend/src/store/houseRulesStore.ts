import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DND_RULES, PATHFINDER_RULES, type HouseRules } from "../../../backend/data/houseRules.ts";
import type { GameName } from "./gameStore";

interface HouseRulesStore {
    rules: Record<GameName, HouseRules>;
    changeRules: (game: GameName, changed: Partial<HouseRules>) => void;
}

export const useHouseRulesStore = create<HouseRulesStore>()(persist(
    (set) => ({
        rules: { pathfinder: PATHFINDER_RULES, dnd: DND_RULES },
        changeRules: (game, changed) => set(({ rules }) => ({ rules: { ...rules, [game]: { ...rules[game], ...changed } } })),
    }),
    { name: "house_rules_v1", partialize: ({ rules }) => ({ rules }) },
));
