import { useBattleStore } from "../../store/battleStore";
import { readBattleSession, useBattleSession, writeBattleSession, type BattleSession } from "../../utils/battleSession";

export type BonusValues = Record<string, number>;

export type OffensiveBonuses = Record<string, { attack?: BonusValues; damage?: BonusValues }>;

export type DefensiveBonuses = Record<string, BonusValues>;

interface FullArsenal {
    selectedWeapons: string[];
    selectedSpells: string[];
    offensiveBonuses: OffensiveBonuses;
    defensiveBonuses: DefensiveBonuses;
}

const noBonus: BonusValues = { circumstance: 0, item: 0, status: 0 };
const BLANK_ARSENAL: FullArsenal = {
    selectedWeapons: [],
    selectedSpells: [],
    offensiveBonuses: { weapon: { attack: noBonus, damage: noBonus }, dc: { attack: noBonus, damage: noBonus } },
    defensiveBonuses: { ac: noBonus, fortitude: noBonus, reflex: noBonus, will: noBonus },
};

const arsenalIn = (session: BattleSession, characterID: string) => ({ ...BLANK_ARSENAL, ...session[characterID] }) as FullArsenal;

function deselectAction(name: string) {
    const { action, setSelectedAction } = useBattleStore.getState();
    if (action.selected === name) setSelectedAction("", "", "");
}

export function useArsenal(characterID: string) {
    const arsenal = arsenalIn(useBattleSession(), characterID);
    const save = (patch: Partial<FullArsenal>) => {
        const session = readBattleSession();
        writeBattleSession({ ...session, [characterID]: { ...arsenalIn(session, characterID), ...patch } });
    };

    return {
        arsenal, save,
        toggle: (key: "selectedWeapons" | "selectedSpells", name: string) => {
            const removing = arsenal[key].includes(name);
            if (removing) deselectAction(name);
            save({ [key]: removing ? arsenal[key].filter(n => n !== name) : [...arsenal[key], name] });
        },
    };
}
