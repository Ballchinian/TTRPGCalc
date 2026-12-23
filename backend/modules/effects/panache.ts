import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "panache",
    maxLevel: 1,
    category: "effect",
    defaultDuration: { type: "manual" },
    description: `You're filled with daring flair. While you have panache, qualifying weapons can use Precise Strike (and Finishers) - see your class option.`,
} satisfies EffectModule;
