import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "mutagen",
    maxLevel: "infinite",
    category: "effect",
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "item", affectedStats: ["ac"], operation: "subtract", fixedValue: 1 },
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "same", filter: [{ melee: true }], label: "Mutagen" },
    description: `You've drunk a bestial mutagen. You deal this much additional damage with melee and unarmed Strikes and take a -1 item penalty to AC. It lasts about ten minutes: remove it when it wears off.`
} satisfies EffectModule;
