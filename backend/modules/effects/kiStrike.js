export default {
    name: "ki-strike",
    //value holds how many d6 the Strike adds (set by Ki Strike / config) - no level cap
    maxLevel: "infinite",
    category: "effect",
    //Spent on the turn it is cast, so it clears when the next combatant takes theirs
    defaultDuration: { type: "currentTurn" },
    statModifier: { bonusType: "status", affectedStats: ["strHit", "dexHit"], operation: "add", fixedValue: 1 },
    /*
        Ki Strike buys one Strike, and the closest the engine models is the first attack of the turn.
        A monk who Flurries and wants the dice on the second swing has to move them by hand.
    */
    strikeDamage: { kind: "dice", fromValue: true, diceFaces: 6, category: "untyped", damageType: "same", onlyFirstAttack: true, label: "Ki Strike" },
    description: `You focus your ki into a single blow. Your next Strike this turn takes a +1 status bonus to the attack roll and deals extra damage. Only the first Strike of the turn is given the dice here.`
};
