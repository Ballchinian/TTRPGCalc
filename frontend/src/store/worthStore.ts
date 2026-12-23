import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ChosenAction } from "../../../backend/modules/worth/outcomes.ts";

export interface PickedOption extends ChosenAction {
    targetIds: string[];
}

//Without a target while the other side is empty
export interface PickedUsual extends ChosenAction {
    times: number;
    targetId: string | null;
}

export type UsualPicks = Record<string, PickedUsual | null | undefined>;

interface WorthPicks {
    heroId: string | null;
    options: (PickedOption | null)[];
    usual: UsualPicks;
    foesOffGuard: boolean;
}

interface WorthStore extends WorthPicks {
    setHero: (heroId: string) => void;
    setOption: (index: number, option: PickedOption | null) => void;
    setUsual: (id: string, action: PickedUsual | null) => void;
    setFoesOffGuard: (foesOffGuard: boolean) => void;
}

const NOTHING_PICKED: WorthPicks = { heroId: null, options: [null, null], usual: {}, foesOffGuard: false };

export const useWorthStore = create<WorthStore>()(persist(
    (set) => ({
        ...NOTHING_PICKED,

        setHero: (heroId) => set({ heroId, options: [null, null] }),
        setOption: (index, option) => set(state => ({
            options: state.options.map((o, i) => (i === index ? option : o)),
        })),
        setUsual: (id, action) => set(state => ({ usual: { ...state.usual, [id]: action } })),
        setFoesOffGuard: (foesOffGuard) => set({ foesOffGuard }),
    }),
    {
        name: "worth_v1",
        partialize: ({ heroId, options, usual, foesOffGuard }) => ({ heroId, options, usual, foesOffGuard }),
    },
));
