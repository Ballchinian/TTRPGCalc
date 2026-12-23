import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "arcane-cascade",
    maxLevel: "infinite",
    category: "stance",
    defaultDuration: { type: "manual" },
    //PF2e uses the type of the last spell cast, which is not recorded here, so the sheet names it
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "force", damageTypeFromConfig: "cascadeDamageType", filter: [{ melee: true }], label: "Arcane Cascade" },
    description: `You're in an arcane cascade stance, dealing this much extra damage on your melee Strikes, of the type set on your sheet. In PF2e that type follows your most recent spell. Remove when you leave the stance.`,
} satisfies EffectModule;
