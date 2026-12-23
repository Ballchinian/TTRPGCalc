import { create } from "zustand";
import { apiFetch } from "../auth";
import { BACKEND_BASE_URL } from "../config";

const ENDPOINTS = {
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
const NOT_AN_ATTACK = { mapPenalty: 5, countsAsAttack: false };

const toSpellData = (items) =>
    (items.spells || []).map(({ name, targetType, actionCost }) => ({ name, targetType, actionCost }));

async function fetchJson(path) {
    const res = await apiFetch(`${BACKEND_BASE_URL}${path}`);
    if (!res) throw new Error(`Auth redirect on ${path}`);
    if (!res.ok) throw new Error(`Server error ${res.status} on ${path}`);
    return res.json();
}

async function fetchEverything() {
    const loaded = await Promise.all(Object.entries(ENDPOINTS).map(async ([key, path]) => [key, await fetchJson(path)]));
    const { characters, ...data } = Object.fromEntries(loaded);
    return {
        ...data,
        characterList: Array.isArray(characters) ? characters : Object.values(characters),
        globalActionNames: Object.keys(data.globalActions),
        spellData: toSpellData(data.allItems),
    };
}

function traitsOf(name, { globalActions, featureActions, allItems }) {
    const item = globalActions[name] ?? featureActions[name];
    const saved = (items) => items?.find(i => i.name === name)?.traits;
    return item?.traits ?? saved(allItems.weapons) ?? saved(allItems.spells) ?? [];
}

const upsert = (list, char) => (list.some(c => c._id === char._id)
    ? list.map(c => (c._id === char._id ? char : c))
    : [...list, char]);

export const useGameDataStore = create((set, get) => ({
    characterList: [],
    globalActionNames: [],
    globalActions: {},
    featureActions: {},
    globalEffects: [],
    offGuardActions: [],
    spellData: [],
    allItems: {},
    traitDefs: {},
    damageTypes: [],
    damageCategories: [],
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

    upsertCharacter: (char) => set(state => ({ characterList: upsert(state.characterList, char) })),

    refreshItems: async () => {
        try {
            const allItems = await fetchJson(ENDPOINTS.allItems);
            set({ allItems, spellData: toSpellData(allItems) });
        } catch { /* the items already loaded stay usable */ }
    },

    getActionTraits: (name) => {
        const traits = name ? traitsOf(name, get()) : [];
        return Object.assign({ ...NOT_AN_ATTACK }, ...traits.map(t => get().traitDefs[t.name ?? t]?.effects));
    },
}));
