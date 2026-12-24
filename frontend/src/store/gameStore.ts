import { create } from "zustand";
import { persist } from "zustand/middleware";

export type GameName = "pathfinder" | "dnd";

interface GameStore {
    game: GameName;
    setGame: (game: GameName) => void;
}

export const useGameStore = create<GameStore>()(persist(
    (set) => ({ game: "pathfinder", setGame: (game) => set({ game }) }),
    { name: "game_v1", partialize: ({ game }) => ({ game }) },
));
