export default {
    name: "cover",
    //Greater cover is +4, which is the largest bonus the three degrees offer
    maxLevel: 4,
    defaultDuration: { type: "manual" },
    //The stored value is the bonus itself, so lesser/standard/greater are 1/2/4
    statModifier: { bonusType: "circumstance", affectedStats: ["ac", "reflex", "stealth"], operation: "add" },
    description: `Something between you and an attacker blocks part of the shot. Set the value to the degree of cover: 1 for lesser cover, 2 for standard cover, 4 for greater cover. It is a circumstance bonus to AC, to Reflex saves against area effects, and to Stealth checks to Hide or Sneak.`
};
