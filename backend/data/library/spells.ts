import type { ActionEffect, ActionModule, Check, DamageEffect, Outcomes, Trait } from "../../types/action.ts";
import type { DurationType } from "../durationDefs.ts";
import type { SPELL_TRADITIONS } from "../spellTraditions.ts";
import type { Dice } from "../../utility/diceUtils.ts";

export interface SpellEntry extends ActionModule {
    actionCost: number;
    tradition: (typeof SPELL_TRADITIONS)[number][];
    rank: number;
    description: string;
}

const CANTRIP = 0;
const ATTACK: Check = { targetStat: "ac", actorStat: "spellAttack" };
const save = (targetStat: "fortitude" | "reflex" | "will"): Check => ({ targetStat, actorStat: "dc" });

const traits = (...names: string[]): Trait[] => names.map(name => ({ name }));

const roll = (numRolled: number, diceRolled: number, modifier = 0): Dice => ({ numRolled, diceRolled, modifier });

const damage = (number: Dice, damageType: string): DamageEffect => ({ type: "damage", number, damageType });

const condition = (name: string, adjustBy: number, type: DurationType, remaining?: number): ActionEffect =>
    ({ type: "addCondition", condition: name, adjustBy, duration: { type, ...(remaining && { remaining }) } });

const always = (effect: ActionEffect): Outcomes => ({
    criticalSuccess: { effects: [] },
    success: { effects: [effect] },
    failure: { effects: [] },
    criticalFailure: { effects: [] },
});

const onHit = (hit: DamageEffect): Outcomes => ({
    ...always(hit),
    criticalSuccess: { effects: [{ ...hit, multiplier: 2 }] },
});

const onSave = (hit: DamageEffect, extra: { failure?: ActionEffect[]; criticalFailure?: ActionEffect[] } = {}): Outcomes => ({
    criticalSuccess: { effects: [] },
    success: { effects: [{ ...hit, multiplier: 0.5 }] },
    failure: { effects: [hit, ...(extra.failure ?? [])] },
    criticalFailure: { effects: [{ ...hit, multiplier: 2 }, ...(extra.criticalFailure ?? [])] },
});

export const SPELLS: readonly SpellEntry[] = [
    {
        name: "Electric Arc", category: "spell", type: "roll", targetType: "single", actionCost: 2, rank: CANTRIP,
        tradition: ["arcane", "primal"],
        traits: traits("cantrip", "concentrate", "electricity", "manipulate"),
        check: save("reflex"), basicSave: true,
        outcomes: onSave(damage(roll(2, 4), "Electricity")),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 4 } },
        description: "Lightning that can jump to a second foe. A cantrip, so it never runs out.",
    },
    {
        name: "Telekinetic Projectile", category: "spell", type: "roll", targetType: "single", actionCost: 2, rank: CANTRIP,
        tradition: ["arcane", "occult"],
        traits: traits("attack", "cantrip", "concentrate", "manipulate"),
        check: ATTACK,
        outcomes: onHit(damage(roll(2, 6), "Bludgeoning")),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 6 } },
        description: "Hurls a loose object at one foe. A cantrip, so it never runs out.",
    },
    {
        name: "Divine Lance", category: "spell", type: "roll", targetType: "single", actionCost: 2, rank: CANTRIP,
        tradition: ["divine"],
        traits: traits("attack", "cantrip", "concentrate", "manipulate", "sanctified", "spirit"),
        check: ATTACK,
        outcomes: onHit(damage(roll(2, 4), "Spirit")),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 4 } },
        description: "A ray of sacred power at one foe. A cantrip, so it never runs out.",
    },
    {
        name: "Void Warp", category: "spell", type: "roll", targetType: "single", actionCost: 2, rank: CANTRIP,
        tradition: ["arcane", "divine", "occult"],
        traits: traits("cantrip", "concentrate", "manipulate", "void"),
        check: save("fortitude"), basicSave: true,
        outcomes: onSave(damage(roll(2, 4), "Void"), { criticalFailure: [condition("enfeebled", 1, "startOfNextTurn")] }),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 4 } },
        description: "Drains the life from one living foe. A cantrip, so it never runs out.",
    },
    {
        name: "Fear", category: "spell", type: "roll", targetType: "single", actionCost: 2, rank: 1,
        tradition: ["arcane", "divine", "occult", "primal"],
        traits: traits("concentrate", "emotion", "fear", "manipulate", "mental"),
        check: save("will"),
        outcomes: {
            criticalSuccess: { effects: [] },
            success: { effects: [condition("frightened", 1, "decrement")] },
            failure: { effects: [condition("frightened", 2, "decrement")] },
            criticalFailure: { effects: [condition("frightened", 3, "decrement"), condition("fleeing", 1, "startOfNextTurn")] },
        },
        description: "No damage, but a frightened foe is worse at everything, so your whole group does better.",
    },
    {
        name: "Breathe Fire", category: "spell", type: "roll", targetType: "aoe", actionCost: 2, rank: 1,
        tradition: ["arcane", "primal"],
        traits: traits("concentrate", "fire", "manipulate"),
        check: save("reflex"), basicSave: true,
        outcomes: onSave(damage(roll(2, 6), "Fire")),
        heightening: { interval: 1, dice: { numRolled: 2, diceRolled: 6 } },
        description: "A short cone of flame that burns everyone standing close in front of you.",
    },
    {
        name: "Force Barrage", category: "spell", type: "automatic", targetType: "single", actionCost: 3, rank: 1,
        tradition: ["arcane", "occult"],
        traits: traits("concentrate", "force", "manipulate"),
        outcomes: always(damage(roll(3, 4, 3), "Force")),
        heightening: { interval: 2, dice: { numRolled: 3, diceRolled: 4 }, flat: 3 },
        description: "Three darts of magic that never miss. This is the version that takes your whole turn.",
    },
    {
        name: "Heal", category: "spell", type: "automatic", targetType: "single", actionCost: 2, rank: 1,
        tradition: ["divine", "primal"],
        traits: traits("concentrate", "healing", "manipulate", "vitality"),
        outcomes: always({ type: "healing", number: roll(1, 8, 8) }),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 8 }, flat: 8 },
        description: "Restores a living ally's hit points from a distance.",
    },
    {
        name: "Noise Blast", category: "spell", type: "roll", targetType: "aoe", actionCost: 2, rank: 2,
        tradition: ["arcane", "divine", "occult"],
        traits: traits("concentrate", "manipulate", "sonic"),
        check: save("fortitude"),
        outcomes: onSave(damage(roll(2, 10), "Sonic"), {
            failure: [condition("deafened", 1, "startOfNextTurn")],
            criticalFailure: [condition("deafened", 1, "rounds", 10), condition("stunned", 1, "manual")],
        }),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 10 } },
        description: "A burst of sound that hurts a small group and can deafen or stun them.",
    },
    {
        name: "Fireball", category: "spell", type: "roll", targetType: "aoe", actionCost: 2, rank: 3,
        tradition: ["arcane", "primal"],
        traits: traits("concentrate", "fire", "manipulate"),
        check: save("reflex"), basicSave: true,
        outcomes: onSave(damage(roll(6, 6), "Fire")),
        heightening: { interval: 1, dice: { numRolled: 2, diceRolled: 6 } },
        description: "A big explosion far away. Best when it can catch several foes at once.",
    },
    {
        name: "Lightning Bolt", category: "spell", type: "roll", targetType: "aoe", actionCost: 2, rank: 3,
        tradition: ["arcane", "primal"],
        traits: traits("concentrate", "electricity", "manipulate"),
        check: save("reflex"), basicSave: true,
        outcomes: onSave(damage(roll(4, 12), "Electricity")),
        heightening: { interval: 1, dice: { numRolled: 1, diceRolled: 12 } },
        description: "Strikes every creature in a long straight line.",
    },
];
