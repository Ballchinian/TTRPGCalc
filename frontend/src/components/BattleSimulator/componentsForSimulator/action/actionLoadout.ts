import { readBattleSession } from "../../../../utils/battleSession";

const listOf = (names?: string[]) => (Array.isArray(names) ? names : []);

export function actionLoadout(sourceID: string | undefined) {
    const session = sourceID ? readBattleSession()[sourceID] : undefined;
    return { weapons: listOf(session?.selectedWeapons), spells: listOf(session?.selectedSpells) };
}
