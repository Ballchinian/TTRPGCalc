import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "devised",
    //value holds the number of Strategic Strike dice (1d6 at low levels, scaling up) - no level cap
    maxLevel: "infinite",
    category: "effect",
    //PF2e gives the stratagem to a Strike "later this round", so an unspent one does not wait around
    defaultDuration: { type: "currentTurn" },
    /*
        Strategic Strike: this many d6 of precision damage on your next Strike against the devised
        target, with an agile or finesse weapon or unarmed attack. The same Strike may roll
        Intelligence in place of Strength or Dexterity, and uses the d20 rolled when the stratagem
        was devised: both are read in injectStrikeAugments and applied in formatAction.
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
    /*
        The stratagem buys one Strike, so the dice, the Intelligence substitution and the pre-rolled
        d20 all leave with it, hit or miss. A Strike the filter rejects spends nothing: it never got
        the stratagem to begin with.
    */
    consumedByStrike: true,
    description: `You've devised a stratagem: your next Strike with an agile or finesse weapon gains this many d6 of precision damage, may roll INT Hit instead of your usual attack bonus, and uses the d20 rolled when you devised it. That Strike spends it, and an unspent one lasts until the end of your turn.`,
} satisfies EffectModule;
