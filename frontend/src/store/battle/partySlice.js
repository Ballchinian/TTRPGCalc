import { applyRenames, createBattleCharacter, foldResilientSaves, resolveDisplayName } from "../battleStoreUtils";
import { changeMember, memberOf, partyOf } from "./combatants";

function withAdded({ parties }, char, side) {
    const { displayName, renames } = resolveDisplayName(char.characterName, parties.heroes, parties.foes);
    const renamed = applyRenames(parties, renames);
    const party = partyOf(side);
    return { parties: { ...renamed, [party]: [...renamed[party], createBattleCharacter(char, side, displayName)] } };
}

function withRemoved({ parties, target }, side, id) {
    const party = partyOf(side);
    return {
        parties: { ...parties, [party]: parties[party].filter(c => c.id !== id) },
        target: {
            ...target,
            activeActor: target.activeActor?.id === id ? null : target.activeActor,
            selectedTargetCharacters: (target.selectedTargetCharacters || []).filter(t => t.id !== id),
        },
    };
}

const withFreshStats = (char, fresh) => ({
    ...char,
    stats: {
        ...foldResilientSaves(fresh.stats),
        maxHealth: fresh.stats.attributes?.hp ?? char.stats.maxHealth ?? 0,
        currentHealth: char.stats.currentHealth,
        tempHP: char.stats.tempHP ?? 0,
    },
    resistances: fresh.resistances ?? [],
    weaknesses: fresh.weaknesses ?? [],
    immunities: fresh.immunities ?? [],
    classOption: fresh.classOption ?? char.classOption ?? null,
});

export const createPartySlice = (set, get) => ({
    addHero: (char) => set(state => withAdded(state, char, "hero")),
    addFoe: (char) => set(state => withAdded(state, char, "foe")),
    updateCharacterInList: (side, id, change) => set(state => changeMember(state, { side, id }, change)),
    deleteCharacterFromList: (side, id) => set(state => withRemoved(state, side, id)),
    getCharByRef: (ref) => (ref && memberOf(get().parties, ref)) || null,

    syncPartyStats: (savedCharacters) => set(({ parties }) => {
        const bySourceID = Object.fromEntries(savedCharacters.map(c => [c._id, c]));
        const sync = (char) => (bySourceID[char.sourceID] ? withFreshStats(char, bySourceID[char.sourceID]) : char);
        return { parties: { heroes: parties.heroes.map(sync), foes: parties.foes.map(sync) } };
    }),
});
