import { readBattleSession } from "../../../../utils/battleSession";

const listOf = (names) => (Array.isArray(names) ? names : []);

export function actionLoadout(sourceID) {
    const session = readBattleSession()?.[sourceID];
    return { weapons: listOf(session?.selectedWeapons), spells: listOf(session?.selectedSpells) };
}
