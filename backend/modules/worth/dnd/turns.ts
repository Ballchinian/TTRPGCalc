import { byId, swap } from "../creatures.ts";
import { chanceToFailSave } from "./rolls.ts";
import type { Degree } from "../outcomes.ts";
import type { TurnEnd, TurnStart } from "../rules.ts";
import type { DndCreature, DndEffect } from "./creature.ts";
import type { DndOutcome } from "./findOutcome.ts";

export const attacksLeft = ({ attacksLeft: left, attacksPerTurn }: DndCreature) => left ?? attacksPerTurn;

//SRD 5.2.1: standing up costs half a creature's movement and none of its attacks
export function beginTurn({ combatants, actorId }: TurnStart<DndCreature>) {
    const actor = byId(combatants, actorId);
    return swap(combatants, { ...actor, attacksLeft: actor.attacksPerTurn, effects: actor.effects.filter(e => e.slug !== "prone") });
}

export const takeAction = (combatants: DndCreature[], actor: DndCreature, { cost, attacked }: DndOutcome) => combatants.map(c => ({
    ...c,
    ...(c.id === actor.id && { attacksLeft: attacksLeft(c) - cost }),
    effects: attacked.includes(c.id) ? c.effects.filter(e => e.slug !== "guiding bolt") : c.effects,
}));

const afterSave = (effect: DndEffect, creature: DndCreature): DndEffect => {
    if (!effect.repeatsSave) return effect;
    const { ability, dc } = effect.repeatsSave;
    return { ...effect, holding: effect.holding * chanceToFailSave(creature, ability, dc) };
};

export function finishTurn({ combatants, actorId }: TurnEnd<DndCreature>) {
    const actor = byId(combatants, actorId);
    return swap(combatants, { ...actor, effects: actor.effects.map(e => afterSave(e, actor)) });
}

export function landDegree(blank: DndCreature[], _hero: DndCreature, targetId: string, { conditions }: Degree<DndEffect>) {
    const target = byId(blank, targetId);
    return swap(blank, { ...target, effects: [...target.effects, ...conditions] });
}

export const landAutomatic = (blank: DndCreature[], _hero: DndCreature, { targets }: NonNullable<DndOutcome["applied"]>) =>
    targets.reduce((all, { id, effects }) => swap(all, { ...byId(all, id), effects }), blank);
