import { grantTempHP } from "../../utility/hpPools.ts";
import { conditionResolution } from "./actionResolution.ts";
import { createDamageDealer, heal, type DiceRolling } from "./hitPointEffects.ts";
import { applyPersistentDamage } from "./persistentDamage.ts";
import { spellResistanceOf } from "./spellResistance.ts";
import type { ActionEffect } from "../../types/action.ts";
import type { Combatant } from "../../types/combatant.ts";
import type { Provenance } from "../../types/condition.ts";
import type { ActionEntry } from "../../types/resolution.ts";

//Everyone the action touches, replaced as its effects land
export interface Board {
    actor: Combatant;
    targets: Record<string, Combatant>;
}

const landsOnActor = (effect: ActionEffect) =>
    effect.type !== "damage" && effect.type !== "healing" && effect.target === "activeActor";

export function applyEntry(entry: ActionEntry, board: Board, rolling: DiceRolling, provenance: Provenance): void {
    const defender = board.targets[entry.id];
    const dealDamage = createDamageDealer(defender ?? {}, spellResistanceOf(defender, entry), rolling);

    const applyTo = (char: Combatant, effect: ActionEffect, opponentId: string): Combatant => {
        switch (effect.type) {
            case "damage": return effect.category === "persistent" ? char : dealDamage(char, effect);
            case "healing": return heal(char, effect, rolling);
            case "tempHP": return { ...char, stats: grantTempHP(char.stats, effect.value) };
            case "addCondition":
            case "removeCondition": return conditionResolution([char], effect, { ...provenance, opponentId })[0] ?? char;
        }
    };

    for (const effect of entry.effects) {
        const target = board.targets[entry.id];
        if (landsOnActor(effect)) board.actor = applyTo(board.actor, effect, entry.id);
        else if (target) board.targets[entry.id] = applyTo(target, effect, board.actor.id);
    }

    const struck = board.targets[entry.id];
    if (struck) board.targets[entry.id] = applyPersistentDamage(struck, entry.effects, rolling, provenance);
}
