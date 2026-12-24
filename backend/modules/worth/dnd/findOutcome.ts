import type { HouseRules } from "../../../data/houseRules.ts";
import { SPELLS, type Spell } from "../../../data/dnd/spells.ts";
import { LOST, type ActionOutcome, type Degree, type OutcomeRequest, type TargetDegrees } from "../outcomes.ts";
import { averageHalf, averageOf } from "./dice.ts";
import { attackChances, chanceToFailSave } from "./rolls.ts";
import type { DndCreature, DndEffect, DndWeapon } from "./creature.ts";

export interface DndOutcome extends ActionOutcome<DndCreature, DndEffect> {
    attacked: string[];
}

type Request = OutcomeRequest<DndCreature>;
type Rolled = Pick<DndOutcome, "perTarget" | "rolls">;

const degree = (name: Degree["degree"], chance: number, damage: number, conditions: DndEffect[] = []): Degree<DndEffect> =>
    ({ degree: name, chance, damage, conditions, spends: [] });

const attackDegrees = (
    { critical, hit, miss, lost }: ReturnType<typeof attackChances>, damage: Record<"critical" | "hit" | "miss", number>, conditions?: DndEffect[],
) => [
    degree("criticalSuccess", critical, damage.critical, conditions),
    degree("success", hit, damage.hit, conditions),
    degree("failure", miss, damage.miss),
    degree(LOST, lost, 0),
];

const saveDegrees = (chanceToFail: number, damage: Record<"failed" | "saved", number>, conditions?: DndEffect[]) => [
    degree("success", 1 - chanceToFail, damage.saved),
    degree("failure", chanceToFail, damage.failed, conditions),
];

function swing({ actor, targets }: Request, weapon: DndWeapon, rules: HouseRules): Rolled {
    const { dice, modifier, graze = 0 } = weapon;
    const rolled = averageOf(dice);
    const critical = 2 * rolled + (rules.criticalDamage === "total" ? 2 : 1) * modifier;
    const damage = { critical, hit: rolled + modifier, miss: graze };
    return {
        rolls: "attack",
        perTarget: targets.map(target => ({ id: target.id, degrees: attackDegrees(attackChances(actor, target, weapon, rules), damage) })),
    };
}

function shove({ targets }: Request, dc: number): Rolled {
    return {
        rolls: "save",
        perTarget: targets.map(target => {
            const ability = target.saves.str >= target.saves.dex ? "str" : "dex";
            return {
                id: target.id,
                degrees: saveDegrees(chanceToFailSave(target, ability, dc), { failed: 0, saved: 0 }, [{ slug: "prone", holding: 1 }]),
            };
        }),
    };
}

function lastingEffect({ inflicts, save }: Spell, target: DndCreature, dc: number): DndEffect[] {
    if (!inflicts || (inflicts.onlyHumanoids && !target.humanoid)) return [];
    return [{ slug: inflicts.slug, holding: 1, ...(save && { repeatsSave: { ability: save, dc } }) }];
}

function cast(
    { actor, targets, action }: Request, spell: Spell, { dc, toHit, halfCantrips }: NonNullable<DndCreature["casting"]>, rules: HouseRules,
): Rolled {
    const above = Math.max(0, (action.castRank ?? 0) - spell.level);
    const dice = spell.dice ? [{ ...spell.dice, count: spell.dice.count + above * (spell.dicePerLevel ?? 0) }] : [];
    const full = averageOf(dice);
    const avoided = dice.length > 0 && (spell.halfOnSave || (halfCantrips && spell.level === 0)) ? averageHalf(dice) : 0;
    const degreesFor = (target: DndCreature): TargetDegrees<DndEffect> => {
        const effects = lastingEffect(spell, target, dc);
        const degrees = spell.save
            ? saveDegrees(chanceToFailSave(target, spell.save, dc), { failed: full, saved: avoided }, effects)
            : attackDegrees(attackChances(actor, target, { toHit, reach: "ranged" }, rules), { critical: 2 * full, hit: full, miss: avoided }, effects);
        return { id: target.id, degrees };
    };
    return { rolls: spell.save ? "save" : "attack", perTarget: targets.map(degreesFor) };
}

function bless({ actor, targets }: Request): Pick<DndOutcome, "applied" | "perTarget" | "rolls"> {
    const blessed = targets.map(target => ({
        ...target, effects: [...target.effects.filter(e => e.slug !== "bless"), { slug: "bless" as const, holding: 1 }],
    }));
    return { applied: { actor, targets: blessed }, perTarget: [], rolls: null };
}

export function outcomeOf(request: Request, rules: HouseRules): DndOutcome | null {
    const { actor, targets, action } = request;
    const finished = (rolled: Rolled & Partial<DndOutcome>, cost: number): DndOutcome => ({
        applied: null, area: false, cost, attacked: rolled.rolls === "attack" ? targets.map(t => t.id) : [], ...rolled,
    });

    if (action.type === "weapon") {
        const weapon = actor.weapons.find(w => w.name === action.name);
        return weapon ? finished(swing(request, weapon, rules), 1) : null;
    }
    if (action.name === "Shove") return actor.shoveDC ? finished(shove(request, actor.shoveDC), 1) : null;

    const spell = SPELLS.find(s => s.name === action.name);
    if (!spell || !actor.casting) return null;
    const rolled = spell.blesses ? bless(request) : cast(request, spell, actor.casting, rules);
    return finished({ ...rolled, area: spell.reaches === "area" }, actor.attacksPerTurn);
}
