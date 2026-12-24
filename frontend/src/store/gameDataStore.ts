import { create } from "zustand";
import { apiFetch } from "../auth";
import { BACKEND_BASE_URL } from "../config";
import { actionModules } from "../../../backend/modules/actions/actionModules/actionModules.ts";
import { featureActions } from "../../../backend/modules/classFeatures/featureActions/featureActions.ts";
import { withLibrary } from "../../../backend/modules/library/library.ts";
import type { TraitModule } from "../../../backend/modules/actions/traitModules/traitModules.ts";
import type { StoredCharacter } from "../../../backend/modules/encounter/combatant.ts";
import type { ActionModule, ActionTemplate, Trait } from "../../../backend/types/action.ts";
import type { EffectModule } from "../../../backend/types/effect.ts";

export interface SavedAction extends ActionModule {
    _id: string;
    tradition?: string[];
    actionCost?: number;
}

export interface SavedItems {
    weapons?: SavedAction[];
    spells?: SavedAction[];
}

//Functions do not survive the trip from the server
export type TraitDef = Omit<TraitModule, "resolve">;

export type AttackTraits = { mapPenalty: number; countsAsAttack: boolean } & Record<string, boolean | number>;

interface LoadedData {
    globalActions: Record<string, ActionModule>;
    featureActions: Record<string, ActionTemplate>;
    globalEffects: EffectModule[];
    offGuardActions: string[];
    allItems: SavedItems;
    traitDefs: Record<string, TraitDef>;
    damageTypes: string[];
    damageCategories: string[];
}

export interface GameData extends LoadedData {
    characterList: StoredCharacter[];
    globalActionNames: string[];
    spellData: Pick<SavedAction, "name" | "targetType" | "actionCost">[];
}

interface GameDataStore extends GameData {
    fetchError: string;
    loading: boolean;
    fetchGameData: () => Promise<void>;
    forgetAccount: () => void;
    upsertCharacter: (char: StoredCharacter) => void;
    dropCharacter: (id: string) => void;
    refreshItems: () => Promise<void>;
    getActionTraits: (name: string | null | undefined) => AttackTraits;
}

type ServerData = LoadedData & { characters: StoredCharacter[] | Record<string, StoredCharacter> };

const ENDPOINTS: Record<keyof ServerData, string> = {
    characters: "/characters",
    globalActions: "/actions/globalActions",
    featureActions: "/actions/featureActions",
    globalEffects: "/actions/effects",
    offGuardActions: "/actions/globalOffGuardEffects",
    allItems: "/actions",
    traitDefs: "/actions/traitModules",
    damageTypes: "/actions/damageTypes",
    damageCategories: "/actions/damageCategories",
};
const NOT_AN_ATTACK: AttackTraits = { mapPenalty: 5, countsAsAttack: false };

const toSpellData = (items: SavedItems) =>
    (items.spells || []).map(({ name, targetType, actionCost }) => ({ name, targetType, actionCost }));

async function fetchJson(path: string) {
    const res = await apiFetch(`${BACKEND_BASE_URL}${path}`);
    if (!res) throw new Error(`Auth redirect on ${path}`);
    if (!res.ok) throw new Error(`Server error ${res.status} on ${path}`);
    return res.json();
}

async function fetchEverything(): Promise<GameData> {
    const loaded = await Promise.all(Object.entries(ENDPOINTS).map(async ([key, path]) => [key, await fetchJson(path)]));
    const { characters, allItems: saved, ...data } = Object.fromEntries(loaded) as ServerData;
    const allItems = withLibrary(saved);
    return {
        ...data,
        allItems,
        characterList: Array.isArray(characters) ? characters : Object.values(characters),
        globalActionNames: Object.keys(data.globalActions),
        spellData: toSpellData(allItems),
    };
}

function traitsOf(name: string, { globalActions, featureActions, allItems }: GameData): (Trait | string)[] {
    const item = globalActions[name] ?? featureActions[name];
    const saved = (items: SavedAction[] | undefined) => items?.find(i => i.name === name)?.traits;
    return item?.traits ?? saved(allItems.weapons) ?? saved(allItems.spells) ?? [];
}

const upsert = (list: StoredCharacter[], char: StoredCharacter) => (list.some(c => c._id === char._id)
    ? list.map(c => (c._id === char._id ? char : c))
    : [...list, char]);

const WITHOUT_ACCOUNT: GameData = {
    characterList: [],
    globalActionNames: [],
    globalActions: actionModules,
    featureActions,
    globalEffects: [],
    offGuardActions: [],
    spellData: [],
    allItems: withLibrary<SavedAction>({}),
    traitDefs: {},
    damageTypes: [],
    damageCategories: [],
};

export const useGameDataStore = create<GameDataStore>()((set, get) => ({
    ...WITHOUT_ACCOUNT,
    fetchError: "",
    loading: false,

    fetchGameData: async () => {
        if (get().loading) return;
        set({ loading: true, fetchError: "" });
        try {
            set({ loading: false, ...await fetchEverything() });
        } catch (err) {
            console.error("Failed to load game data:", err);
            set({ loading: false, fetchError: "Failed to load game data. Please refresh." });
        }
    },

    forgetAccount: () => set({ ...WITHOUT_ACCOUNT, fetchError: "" }),

    upsertCharacter: (char) => set(state => ({ characterList: upsert(state.characterList, char) })),

    dropCharacter: (id) => set(state => ({ characterList: state.characterList.filter(c => c._id !== id) })),

    refreshItems: async () => {
        try {
            const allItems = withLibrary<SavedAction>(await fetchJson(ENDPOINTS.allItems));
            set({ allItems, spellData: toSpellData(allItems) });
        } catch { /* the items already loaded stay usable */ }
    },

    getActionTraits: (name) => {
        const traits = name ? traitsOf(name, get()) : [];
        return Object.assign({ ...NOT_AN_ATTACK }, ...traits.map(t => get().traitDefs[typeof t === "string" ? t : t.name]?.effects));
    },
}));
