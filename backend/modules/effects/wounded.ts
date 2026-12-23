import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "wounded",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    description: `You have been badly injured. If you lose the dying condition and then become dying again, your dying value starts at 1 plus your wounded value. If you would become wounded while already wounded, the value increases by 1. The condition ends if someone restores Hit Points to you with Treat Wounds, or if you are restored to full Hit Points and rest for 10 minutes.`
} satisfies EffectModule;
