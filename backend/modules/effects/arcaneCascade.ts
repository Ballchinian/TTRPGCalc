import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "arcane-cascade",
    maxLevel: "infinite",
    category: "stance",
    defaultDuration: { type: "manual" },
    resistsSpells: true,
    //PF2e: casting a spell in the turn the stance begins can swap force for a type it deals, so the sheet names the type
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "force", damageTypeFromConfig: "cascadeDamageType", filter: [{ melee: true }], label: "Arcane Cascade" },
    description: `You're in an arcane cascade stance, dealing this much extra damage on your melee Strikes and resisting this much damage from spells. The extra damage is force. If you cast a spell and then entered the stance in the same turn, it can be a type that spell could deal, which you set on your sheet. Remove when you leave the stance.`,
} satisfies EffectModule;
