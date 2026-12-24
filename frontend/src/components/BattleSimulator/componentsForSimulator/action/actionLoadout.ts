import type { BattleSession } from "../../../../utils/battleSession";

const listOf = (names?: string[]) => (Array.isArray(names) ? names : []);

export function actionLoadout(session: BattleSession, sourceID: string | undefined) {
    const arsenal = sourceID ? session[sourceID] : undefined;
    return { weapons: listOf(arsenal?.selectedWeapons), spells: listOf(arsenal?.selectedSpells) };
}
