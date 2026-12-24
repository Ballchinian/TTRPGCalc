import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "deafened",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "status", affectedStats: ["perception"], operation: "subtract", fixedValue: 2 },
    description: `You can't hear. You automatically critically fail Perception checks that require you to be able to hear. You take a -2 status penalty to Perception checks for initiative, and to checks that involve sound but also rely on other senses. You are immune to auditory effects. An action with the auditory trait needs a DC 5 flat check or it is lost: roll that by hand.`
} satisfies EffectModule;
