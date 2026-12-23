import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "enfeebled",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    //fixedValue intentionally absent: statResolution uses effect.number as the penalty (scales with level)
    //"strDamage" is the melee damage modifier, which PF2e penalises alongside Strength-based checks
    statModifier: { bonusType: "status", affectedStats: ["strChecks", "strDamage"], operation: "subtract" },
    description: `You're physically weakened. Enfeebled always includes a value. When you're enfeebled, you take a status penalty equal to the condition value to Strength-based rolls and DCs, including Strength-based melee attack rolls, Strength-based damage rolls, and Athletics checks.`
} satisfies EffectModule;
