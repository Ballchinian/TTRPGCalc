export default {
    name: "arcane-cascade",
    //value holds the bonus damage (default 1; some feats raise it) - no level cap
    maxLevel: "infinite",
    //A stance, not a formal PF2e condition (drives the UI badge distinction)
    category: "stance",
    defaultDuration: { type: "manual" },
    /*
        Arcane Cascade adds this much damage to melee Strikes only, as force damage. PF2e swaps the
        type for the damage type of the caster's most recent spell, which nothing here tracks, so
        force is the standing default: it is what the stance deals with no spell behind it.
    */
    strikeDamage: { kind: "flat", fromValue: true, category: "untyped", damageType: "force", filter: [{ melee: true }], label: "Arcane Cascade" },
    description: `You're in an arcane cascade stance, dealing this much extra force damage on your melee Strikes. The type follows your most recent spell in PF2e, which is not tracked here. Remove when you leave the stance.`,
};
