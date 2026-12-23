import type { Combatant } from "../../../../backend/types/combatant.ts";
import type { Side } from "../../../../backend/types/condition.ts";
import type { BattleState, ChangeCombatant, CharacterRef, Parties } from "./battleState";

//Everyone in one list for the engine, heroes first
export const combatantsOf = (parties: Parties) => [...parties.heroes, ...parties.foes];
export const partiesFrom = (combatants: Combatant[], heroCount: number): Parties => ({
    heroes: combatants.slice(0, heroCount),
    foes: combatants.slice(heroCount),
});

export const partyOf = (side: Side) => (side === "hero" ? "heroes" : "foes");
export const memberOf = (parties: Parties, { side, id }: CharacterRef) => parties[partyOf(side)].find(c => c.id === id);

export function changeMember(
    { parties, target }: Pick<BattleState, "parties" | "target">, { side, id }: CharacterRef, change: ChangeCombatant,
): Pick<BattleState, "parties" | "target"> {
    const party = partyOf(side);
    const changed = { ...parties, [party]: parties[party].map(c => (c.id === id ? change(c) : c)) };
    const selectedTargetCharacters = target.selectedTargetCharacters.map(t =>
        (t.id === id && t.side === side ? memberOf(changed, t) ?? t : t));
    return { parties: changed, target: { ...target, selectedTargetCharacters } };
}
