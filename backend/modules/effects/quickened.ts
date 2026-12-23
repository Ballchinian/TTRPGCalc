import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "quickened",
    maxLevel: 1,
    defaultDuration: { type: "endOfNextTurn" },
    extraActions: 1,
    description: `You're able to act more quickly. You gain 1 additional action at the start of your turn each round. Most effects that grant a quickened action restrict what it can be used on: the action is granted here and the restriction is left to you.`
} satisfies EffectModule;
