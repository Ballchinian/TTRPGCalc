import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "mutagen",
    //value holds the melee damage bonus (set by Drink a Mutagen / config) - no level cap
    maxLevel: "infinite",
    //Class state, not a formal PF2e condition (drives the UI badge distinction)
    category: "effect",
    defaultDuration: { type: "manual" },
    //The bestial mutagen's trade: more damage in exchange for AC. Item bonus type, so it does not
    //stack with another item bonus and is not cancelled by a status penalty.
    statModifier: { bonusType: "item", affectedStats: ["ac"], operation: "subtract", fixedValue: 1 },
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "same", filter: [{ melee: true }], label: "Mutagen" },
    description: `You've drunk a bestial mutagen. You deal this much additional damage with melee and unarmed Strikes and take a -1 item penalty to AC. It lasts about ten minutes: remove it when it wears off.`
} satisfies EffectModule;
