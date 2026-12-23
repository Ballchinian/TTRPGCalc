import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "restrained",
    maxLevel: 1,
    cannotAttack: true,
    defaultDuration: { type: "manual" },
    offGuard: true,
    description: `You're tied up and can barely move, or a creature has you pinned. You have the off-guard and immobilized conditions, and you can't use any attack or manipulate actions except to attempt to Escape or Force Open your bonds. Restrained overrides grabbed.`
} satisfies EffectModule;
