/*
    The engine works on one list of combatants; the store keeps two, and their order is the order the
    cards are drawn in. Sliced back apart by count rather than by side so a party's own order survives
    the round trip.
*/
export const combatantsOf = (parties) => [...parties.heroes, ...parties.foes];
export const partiesFrom = (combatants, heroCount) => ({
    heroes: combatants.slice(0, heroCount),
    foes: combatants.slice(heroCount),
});
