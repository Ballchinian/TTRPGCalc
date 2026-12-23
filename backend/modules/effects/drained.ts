import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "drained",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    //fixedValue intentionally absent: statResolution uses effect.number as the penalty (scales with level)
    statModifier: { bonusType: "status", affectedStats: ["conChecks"], operation: "subtract" },
    /*
        The maximum HP loss (drained value times level) is not applied. Max HP is a stored battle
        number the player edits rather than a derived one, so reducing it here would not come back
        when the condition lifts. The description says to move the health bar by hand.
    */
    description: `Blood loss or something similar has leached your vitality. You take a status penalty equal to your drained value on Constitution-based rolls, such as Fortitude saves. You also lose Hit Points equal to your level times the drained value, and your maximum Hit Points are reduced by the same amount. Reduce the health bar by hand: only the Fortitude penalty is tracked here.`
} satisfies EffectModule;
