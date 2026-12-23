import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "off-guard",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    offGuard: true,
    statModifier: { bonusType: "circumstance", affectedStats: ["ac"], operation: "subtract", fixedValue: 2 },
    description: `You're distracted or otherwise unable to focus your full attention on defense. You take a -2 circumstance penalty to AC.`,
} satisfies EffectModule;
