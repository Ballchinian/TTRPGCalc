//Everyone in one list for the engine, heroes first
export const combatantsOf = (parties) => [...parties.heroes, ...parties.foes];
export const partiesFrom = (combatants, heroCount) => ({
    heroes: combatants.slice(0, heroCount),
    foes: combatants.slice(heroCount),
});

export const partyOf = (side) => (side === "hero" ? "heroes" : "foes");
export const memberOf = (parties, { side, id }) => parties[partyOf(side)].find(c => c.id === id);

export function changeMember({ parties, target }, { side, id }, change) {
    const party = partyOf(side);
    const changed = { ...parties, [party]: parties[party].map(c => (c.id === id ? change(c) : c)) };
    const selectedTargetCharacters = target.selectedTargetCharacters.map(t =>
        (t.id === id && t.side === side ? memberOf(changed, t) ?? t : t));
    return { parties: changed, target: { ...target, selectedTargetCharacters } };
}
