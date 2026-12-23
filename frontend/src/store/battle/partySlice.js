import { applyRenames, createBattleCharacter, foldResilientSaves, resolveDisplayName } from "../battleStoreUtils";

export const createPartySlice = (set, get) => ({
    addHero: (char) => set(state => {
        const { displayName, renames } = resolveDisplayName(char.characterName, state.parties.heroes, state.parties.foes);
        const { heroes, foes } = applyRenames(state.parties, renames);
        return { parties: { ...state.parties, heroes: [...heroes, createBattleCharacter(char, "hero", displayName)], foes } };
    }),

    addFoe: (char) => set(state => {
        const { displayName, renames } = resolveDisplayName(char.characterName, state.parties.heroes, state.parties.foes);
        const { heroes, foes } = applyRenames(state.parties, renames);
        return { parties: { ...state.parties, foes: [...foes, createBattleCharacter(char, "foe", displayName)], heroes } };
    }),

    //Applies an updater function to a specific character; also keeps selectedTargetCharacters in sync
    updateCharacterInList: (side, id, updater) => set(state => {
        const key = side === "hero" ? "heroes" : "foes";
        const updatedList = state.parties[key].map(c => c.id === id ? updater(c) : c);
        const syncedTargets = state.target.selectedTargetCharacters.map(t =>
            t.id === id && t.side === side ? (updatedList.find(c => c.id === id) || t) : t
        );
        return {
            parties: { ...state.parties, [key]: updatedList },
            target: { ...state.target, selectedTargetCharacters: syncedTargets },
        };
    }),

    deleteCharacterFromList: (side, id) => set(state => {
        const key = side === "hero" ? "heroes" : "foes";
        const nextTarget = { ...state.target };
        if (nextTarget.activeActor?.id === id) nextTarget.activeActor = null;
        nextTarget.selectedTargetCharacters = (nextTarget.selectedTargetCharacters || []).filter(t => t.id !== id);
        return {
            parties: { ...state.parties, [key]: state.parties[key].filter(c => c.id !== id) },
            target: nextTarget,
        };
    }),

    getCharByRef: (ref) => {
        if (!ref) return null;
        const { parties } = get();
        const list = ref.side === "hero" ? parties.heroes : parties.foes;
        return list.find(c => c.id === ref.id) || null;
    },

    //Updates base stats for all persisted party members from fresh DB data, preserving live battle state
    syncPartyStats: (freshChars) => set(state => {
        const bySourceID = Object.fromEntries(freshChars.map(c => [c._id, c]));
        const syncChar = (char) => {
            const fresh = bySourceID[char.sourceID];
            if (!fresh) return char;
            return {
                ...char,
                stats: {
                    ...foldResilientSaves(fresh.stats),
                    maxHealth: fresh.stats.attributes?.hp ?? char.stats.maxHealth ?? 0,
                    currentHealth: char.stats.currentHealth,
                    tempHP: char.stats.tempHP ?? 0, //preserve live temp HP across a character edit
                },
                resistances: fresh.resistances ?? [],
                weaknesses: fresh.weaknesses ?? [],
                immunities: fresh.immunities ?? [],
                classOption: fresh.classOption ?? char.classOption ?? null,
            };
        };
        return {
            parties: {
                heroes: state.parties.heroes.map(syncChar),
                foes:   state.parties.foes.map(syncChar),
            },
        };
    }),
});
