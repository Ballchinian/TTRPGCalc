import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "cover",
    //Greater cover is +4, which is the largest bonus the three degrees offer
    maxLevel: 4,
    defaultDuration: { type: "manual" },
    //The stored value is the bonus itself, so lesser/standard/greater are 1/2/4.
    //minValueForStat holds lesser cover to AC: it is not enough to Hide behind, nor to help a
    //Reflex save against an area effect, both of which start at standard cover.
    statModifier: {
        bonusType: "circumstance",
        affectedStats: ["ac", "reflex", "stealth"],
        minValueForStat: { reflex: 2, stealth: 2 },
        operation: "add",
    },
    description: `Something between you and an attacker blocks part of the shot. Set the value to the degree of cover: 1 for lesser cover, 2 for standard cover, 4 for greater cover. It is a circumstance bonus to AC at any degree, and from standard cover up it also covers Reflex saves against area effects and Stealth checks to Hide or Sneak.`
} satisfies EffectModule;
