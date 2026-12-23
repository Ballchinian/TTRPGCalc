import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "unconscious",
    maxLevel: 1,
    cannotAttack: true,
    defaultDuration: { type: "manual" },
    offGuard: true,
    //PF2e: a status penalty, so it stacks with the circumstance penalty from off-guard
    statModifier: { bonusType: "status", affectedStats: ["ac", "perception", "reflex"], operation: "subtract", fixedValue: 4 },
    description: `You're sleeping or knocked out. You can't act. You take a -4 status penalty to AC, Perception, and Reflex saves, and you have the blinded and off-guard conditions. When you gain this condition you fall prone and drop what you were holding.`
} satisfies EffectModule;
