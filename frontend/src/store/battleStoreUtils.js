import { createBattleCharacter as buildCombatant } from "../../../backend/modules/encounter/combatant.ts";
import blankPicture from "../images/characterImages/blank character.png";

export { foldResilientSaves } from "../../../backend/modules/encounter/combatant.ts";

export const createBattleCharacter = (char, side, displayName) =>
    buildCombatant(char, side, displayName, { image: char.image || blankPicture });

export function applyRenames({ heroes, foes }, renames) {
    const rename = (side) => (char) => {
        const found = renames.find(r => r.side === side && r.id === char.id);
        return found ? { ...char, name: found.name } : char;
    };
    return { heroes: heroes.map(rename("hero")), foes: foes.map(rename("foe")) };
}

const numberIn = (name) => Number(name.match(/ (\d+)$/)?.[1] ?? 0);

export function resolveDisplayName(charName, heroes, foes) {
    const namesakes = [...heroes, ...foes].filter(c => c.baseName === charName);
    if (namesakes.length === 0) return { displayName: charName, renames: [] };

    const highest = Math.max(...namesakes.map(c => numberIn(c.name)));
    if (highest > 0) return { displayName: `${charName} ${highest + 1}`, renames: [] };
    return {
        displayName: `${charName} ${namesakes.length + 1}`,
        renames: namesakes.map(({ id, side }, i) => ({ id, side, name: `${charName} ${i + 1}` })),
    };
}
