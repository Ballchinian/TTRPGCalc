import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "persistent",
    maxLevel: "infinite",
    persistent: true,
    defaultDuration: { type: "manual" },
    description: `You take [amount] [type] damage, then attempt a DC 15 flat check to end this condition. Both run at the end of your own turn. With no initiative order rolled there are no turns to hang that on, so they run once at the end of the round instead.`,
} satisfies EffectModule;
