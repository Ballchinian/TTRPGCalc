export default {
    name: "devised",
    //value holds the number of Strategic Strike dice (1d6 at low levels, scaling up) - no level cap
    maxLevel: "infinite",
    category: "effect",
    defaultDuration: { type: "manual" },
    /*
        Strategic Strike: this many d6 of precision damage on your next Strike against the devised
        target, with an agile or finesse weapon or unarmed attack. The same Strike may roll
        Intelligence in place of Strength or Dexterity, and uses the d20 rolled when the stratagem
        was devised: both are read in injectStrikeAugments and applied in formatAction.
        (Auto-consume after the Strike is wired with the Investigator action - for now remove manually.)
    */
    strikeDamage: {
        kind: "dice", fromValue: true, diceFaces: 6, category: "precision", damageType: "same",
        filter: [
            { traitsAny: ["agile", "finesse"], melee: true },
            { group: "brawling", traitsAny: ["agile", "finesse"] },
        ],
        substituteAttackStat: "intHit",
        usesPreRolledAttack: true,
        label: "Strategic Strike",
    },
    description: `You've devised a stratagem: your next Strike with an agile or finesse weapon gains this many d6 of precision damage, may roll INT Hit instead of your usual attack bonus, and uses the d20 rolled when you devised it. Remove after the Strike.`,
};
