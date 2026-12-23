import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "unconscious",
    maxLevel: 1,
    cannotAttack: true,
    defaultDuration: { type: "manual" },
    offGuard: true,
    /*
        fixedValue: 4 overrides effect.value. This is a status penalty, so it stacks with the -2
        circumstance penalty to AC that off-guard already applies.
    */
    statModifier: { bonusType: "status", affectedStats: ["ac", "perception", "reflex"], operation: "subtract", fixedValue: 4 },
    description: `You're sleeping or knocked out. You can't act. You take a -4 status penalty to AC, Perception, and Reflex saves, and you have the blinded and off-guard conditions. When you gain this condition you fall prone and drop what you were holding.`
} satisfies EffectModule;
