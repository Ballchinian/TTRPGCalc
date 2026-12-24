import type { EffectModule } from "../../types/effect.ts";

export default {
    //The stored name keeps the pre-remaster wording so saved battles still load
    name: "inspired-courage",
    maxLevel: 1,
    category: "effect",
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "status", affectedStats: ["attacks"], operation: "add", fixedValue: 1 },
    strikeDamage: { kind: "flat", value: 1, category: "status", damageType: "same", filter: "allStrikes", label: "Courageous Anthem" },
    description: `Courageous Anthem inspires you: you gain a +1 status bonus to attack rolls and deal +1 status damage on your Strikes.`,
} satisfies EffectModule;
