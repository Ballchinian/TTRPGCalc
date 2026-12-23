import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "devised",
    maxLevel: "infinite",
    category: "effect",
    //PF2e: the stratagem is for a Strike "later this round"
    defaultDuration: { type: "currentTurn" },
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
    consumedByStrike: true,
    description: `You've devised a stratagem: your next Strike with an agile or finesse weapon gains this many d6 of precision damage, may roll INT Hit instead of your usual attack bonus, and uses the d20 rolled when you devised it. That Strike spends it, and an unspent one lasts until the end of your turn.`,
} satisfies EffectModule;
