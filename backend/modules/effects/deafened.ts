import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "deafened",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    //fixedValue: 2 overrides effect.value; deafened is always exactly -2 regardless of level
    statModifier: { bonusType: "status", affectedStats: ["perception"], operation: "subtract", fixedValue: 2 },
    description: `You can't hear. You automatically critically fail Perception checks that require you to be able to hear. You take a -2 status penalty to Perception checks to Seek and to initiative rolls. You are immune to auditory effects. You must succeed at a DC 5 flat check to Cast a Spell with a verbal component or the spell is lost.`
} satisfies EffectModule;
