import { create } from "zustand";
import { persist } from "zustand/middleware";

const NOTHING_PICKED = { heroId: null, options: [null, null], usual: {}, foesOffGuard: false };

export const useWorthStore = create(persist(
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
