import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "cover",
    maxLevel: 4,
    defaultDuration: { type: "manual" },
    //PF2e: lesser cover, a value of 1, helps neither Reflex saves nor Stealth
    statModifier: {
        bonusType: "circumstance",
        affectedStats: ["ac", "reflex", "stealth"],
        minValueForStat: { reflex: 2, stealth: 2 },
        operation: "add",
    },
    description: `Something between you and an attacker blocks part of the shot. Set the value to the degree of cover: 1 for lesser cover, 2 for standard cover, 4 for greater cover. It is a circumstance bonus to AC at any degree, and from standard cover up it also covers Reflex saves against area effects and Stealth checks to Hide or Sneak.`
} satisfies EffectModule;
