import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "rage",
    //value holds the rage damage bonus (set by the Rage action / config) - no level cap
    maxLevel: "infinite",
    //Class state, not a formal PF2e condition (drives the UI badge distinction)
    category: "effect",
    defaultDuration: { type: "manual" },
    //fixedValue keeps the -1 AC off the stored value, which is the rage damage, not a condition level
    statModifier: { bonusType: "status", affectedStats: ["ac"], operation: "subtract", fixedValue: 1 },
    //Rage damage: a flat bonus to melee & unarmed Strikes equal to the stored value, matching the
    //weapon's damage type. Doubles on a crit like the rest of the Strike (see injectStrikeAugments).
    //halveWhenAgile is read in conditionStrikeAugments: an agile weapon gets half, rounded down.
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "same", filter: [{ melee: true }], halveWhenAgile: true, label: "Rage" },
    description: `You're filled with rage. While raging you deal this much additional damage on melee and unarmed Strikes (halved if the weapon is agile), gain temporary HP, take a -1 status penalty to AC, and can't use most concentrate actions. Lasts about a minute (remove when you stop raging).`,
} satisfies EffectModule;
