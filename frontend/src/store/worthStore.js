import { create } from "zustand";
import { persist } from "zustand/middleware";

const NOTHING_PICKED = { heroId: null, options: [null, null], usual: {}, foesOffGuard: false };

/*
    What is being compared on "Is it worth it?". The creatures themselves stay in the battle store, so
    ids here can outlive the battle they came from and are checked against the board when read.
*/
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
