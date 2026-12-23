import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "drained",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    statModifier: { bonusType: "status", affectedStats: ["conChecks"], operation: "subtract" },
    //Maximum HP is stored and edited by the player, so a reduction here would not come back when the condition lifts
    description: `Blood loss or something similar has leached your vitality. You take a status penalty equal to your drained value on Constitution-based rolls, such as Fortitude saves. You also lose Hit Points equal to your level times the drained value, and your maximum Hit Points are reduced by the same amount. Reduce the health bar by hand: only the Fortitude penalty is tracked here.`
} satisfies EffectModule;
