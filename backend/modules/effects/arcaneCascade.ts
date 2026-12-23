import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "arcane-cascade",
    //value holds the bonus damage (default 1; some feats raise it) - no level cap
    maxLevel: "infinite",
    //A stance, not a formal PF2e condition (drives the UI badge distinction)
    category: "stance",
    defaultDuration: { type: "manual" },
    /*
        Arcane Cascade adds this much damage to melee Strikes only. PF2e takes the type from the
        caster's most recent spell, which no spell history here can supply, so the magus names it on
        the sheet (cascadeDamageType) and force stands in when nothing was chosen.
    */
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "force", damageTypeFromConfig: "cascadeDamageType", filter: [{ melee: true }], label: "Arcane Cascade" },
    description: `You're in an arcane cascade stance, dealing this much extra damage on your melee Strikes, of the type set on your sheet. In PF2e that type follows your most recent spell. Remove when you leave the stance.`,
} satisfies EffectModule;
