import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "quickened",
    maxLevel: 1,
    //Nearly always "until the end of your next turn"; change it on the badge for a longer effect
    defaultDuration: { type: "endOfNextTurn" },
    //Read at end of round: the creature refreshes with this many actions on top of the usual three
    extraActions: 1,
    description: `You're able to act more quickly. You gain 1 additional action at the start of your turn each round. Most effects that grant a quickened action restrict what it can be used on: the action is granted here and the restriction is left to you.`
} satisfies EffectModule;
