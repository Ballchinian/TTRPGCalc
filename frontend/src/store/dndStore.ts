import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { FOES, HEROES } from "../../../backend/data/dnd/creatures.ts";
import type { PickedOption, PickedUsual, UsualPicks } from "./worthStore";

export type HeroKey = keyof typeof HEROES;
export type FoeKey = keyof typeof FOES;

export interface PickedFoe {
    id: string;
    kind: FoeKey;
}

interface DndPicks {
    heroId: HeroKey;
    foes: PickedFoe[];
    options: (PickedOption | null)[];
    usual: UsualPicks;
}

interface DndStore extends DndPicks {
    setHero: (heroId: HeroKey) => void;
    setOption: (index: number, option: PickedOption | null) => void;
    setUsual: (id: string, action: PickedUsual) => void;
    addFoe: (kind: FoeKey) => void;
    removeFoe: (id: string) => void;
}

const EXAMPLE: DndPicks = {
    heroId: "wizard",
    foes: [{ id: "foe-1", kind: "knight" }, { id: "foe-2", kind: "bandit-captain" }, { id: "foe-3", kind: "ogre" }],
    options: [
        { type: "spell", name: "Hold Person", castRank: 2, targetIds: ["foe-1"] },
        { type: "spell", name: "Fireball", castRank: 3, targetIds: ["foe-1", "foe-2", "foe-3"] },
    ],
    usual: {},
};

const freeId = (foes: PickedFoe[]) => `foe-${Math.max(0, ...foes.map(f => Number(f.id.replace("foe-", "")))) + 1}`;

export const useDndStore = create<DndStore>()(persist(
    (set) => ({
        ...EXAMPLE,
        setHero: (heroId) => set({ heroId, options: [null, null] }),
        setOption: (index, option) => set(state => ({ options: state.options.map((o, i) => (i === index ? option : o)) })),
        setUsual: (id, action) => set(state => ({ usual: { ...state.usual, [id]: action } })),
        addFoe: (kind) => set(({ foes }) => ({ foes: [...foes, { id: freeId(foes), kind }] })),
        removeFoe: (id) => set(({ foes }) => ({ foes: foes.filter(f => f.id !== id) })),
    }),
    { name: "dnd_v1", partialize: ({ heroId, foes, options, usual }) => ({ heroId, foes, options, usual }) },
));
