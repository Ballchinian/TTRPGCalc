import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "inner-upheaval",
    //value holds how many d6 the Strike adds (set by Inner Upheaval / config) - no level cap
    maxLevel: "infinite",
    category: "effect",
    //Spent on the turn it is cast, so it clears when the next combatant takes theirs
    defaultDuration: { type: "currentTurn" },
    statModifier: { bonusType: "status", affectedStats: ["strHit", "dexHit"], operation: "add", fixedValue: 1 },
    /*
        Inner Upheaval buys exactly one Strike, so the attack bonus and the dice have to leave
        together: consumedByStrike drops the whole condition once a Strike has used it, rather than
        letting the bonus ride every swing while the dice go to one of them.
    */
    consumedByStrike: true,
    strikeDamage: { kind: "dice", fromValue: true, diceFaces: 6, category: "untyped", damageType: "same", label: "Inner Upheaval" },
    description: `You focus your ki into a single blow. Your next Strike this turn takes a +1 status bonus to the attack roll and deals extra damage, and both are spent by that Strike.`
} satisfies EffectModule;
