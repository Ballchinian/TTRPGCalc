import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "paralyzed",
    maxLevel: 1,
    cannotAttack: true,
    defaultDuration: { type: "manual" },
    offGuard: true,
    description: `Your body is frozen in place. You have the off-guard condition and can't act except to Recall Knowledge and use actions that require only the use of your mind. Your senses still function, but only in the areas you can perceive without moving your body, and you can't Seek.`
} satisfies EffectModule;
