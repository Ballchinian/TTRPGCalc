import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "inner-upheaval",
    maxLevel: "infinite",
    category: "effect",
    defaultDuration: { type: "currentTurn" },
    statModifier: { bonusType: "status", affectedStats: ["strHit", "dexHit"], operation: "add", fixedValue: 1 },
    consumedByStrike: true,
    strikeDamage: { kind: "dice", fromValue: true, diceFaces: 6, category: "untyped", damageType: "same", label: "Inner Upheaval" },
    description: `You focus your ki into a single blow. Your next Strike this turn takes a +1 status bonus to the attack roll and deals extra damage, and both are spent by that Strike.`
} satisfies EffectModule;
