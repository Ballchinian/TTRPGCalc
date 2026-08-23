import blankPicture from '../images/characterImages/blank character.png';
import { createBattleCharacter as buildCombatant } from '../../../backend/modules/encounter/combatant.js';

/*
    The battle character is built on the server, because the loop builds the same thing and a run whose
    creatures differ from the simulator's is measuring a different character. Only the placeholder
    portrait stays here: what a creature looks like is a view concern and the engine has no use for it.
*/
export { foldResilientSaves } from '../../../backend/modules/encounter/combatant.js';

export const createBattleCharacter = (char, side, displayName) =>
    buildCombatant(char, side, displayName, { image: char.image || blankPicture });

export function applyRenames(parties, renames) {
    let { heroes, foes } = parties;
    renames.forEach(r => {
        if (r.side === "hero") heroes = heroes.map(c => c.id === r.id ? { ...c, name: r.name } : c);
        else foes = foes.map(c => c.id === r.id ? { ...c, name: r.name } : c);
    });
    return { heroes, foes };
}

export function resolveDisplayName(charName, heroes, foes) {
    const sameBase = [...heroes, ...foes].filter(c => c.baseName === charName);
    if (sameBase.length === 0) return { displayName: charName, renames: [] };

    const highestNum = sameBase.reduce((max, c) => {
        const m = c.name.match(/ (\d+)$/);
        return m ? Math.max(max, parseInt(m[1])) : max;
    }, 0);

    if (highestNum === 0) {
        //All existing entries are unnumbered, rename every one of them sequentially
        return {
            displayName: `${charName} ${sameBase.length + 1}`,
            renames: sameBase.map((c, i) => ({ id: c.id, side: c.side, name: `${charName} ${i + 1}` })),
        };
    }
    return { displayName: `${charName} ${highestNum + 1}`, renames: [] };
}
