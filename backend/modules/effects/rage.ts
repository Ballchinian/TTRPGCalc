import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "rage",
    maxLevel: "infinite",
    category: "effect",
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "status", affectedStats: ["ac"], operation: "subtract", fixedValue: 1 },
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "same", filter: [{ melee: true }], halveWhenAgile: true, label: "Rage" },
    description: `You're filled with rage. While raging you deal this much additional damage on melee and unarmed Strikes (halved if the weapon is agile), gain temporary HP, take a -1 status penalty to AC, and can't use most concentrate actions. Lasts about a minute (remove when you stop raging).`,
} satisfies EffectModule;
