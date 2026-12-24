import type { GameName } from "../store/gameStore";

export interface GameWords {
    label: string;
    actionsOf: string;
    spellLevel: string;
    leftover: string;
}

export const GAMES: Record<GameName, GameWords> = {
    pathfinder: {
        label: "Pathfinder", actionsOf: "Pathfinder 2e", spellLevel: "rank", leftover: "Attacks with the actions left this turn",
    },
    dnd: { label: "D&D", actionsOf: "D&D", spellLevel: "level", leftover: "Attacks left this turn" },
};
