export default {
    name: "frightened",
    maxLevel: 10,
    defaultDuration: { type: "decrement" },
    //fixedValue intentionally absent: statResolution uses effect.number as the penalty (scales with level)
    statModifier: { bonusType: "status", affectedStats: ["checks", "dcs"], operation: "subtract" },
    description: `You're gripped by fear and struggle to control your nerves. You take a status penalty equal to this value to all your checks and DCs. In PF2e the value decreases by 1 at the end of each of your turns; here it decreases once at the end of the round, so a creature frightened after it has already acted keeps the value a little longer than it should.`
};
