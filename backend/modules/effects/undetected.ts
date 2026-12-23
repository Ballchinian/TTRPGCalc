import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "undetected",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    targetFlatCheck: { dc: 11 },
    description: `A creature has no idea where you are. It can only target the square it guesses you occupy, and must succeed at a DC 11 flat check to affect you, and it is off-guard to you. Name who cannot see you when you apply this; naming nobody means nobody can.`
} satisfies EffectModule;
