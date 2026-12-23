import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "sickened",
    maxLevel: 10,
    defaultDuration: { type: "manual" },
    //fixedValue intentionally absent: statResolution uses effect.number as the penalty (scales with level)
    statModifier: { bonusType: "status", affectedStats: ["checks", "dcs"], operation: "subtract" },
    description: `You feel ill. You take a status penalty equal to this value on all your checks and DCs. You can't willingly ingest anything. You can spend a single action retching in an attempt to recover, which lets you attempt a Fortitude save against the DC of the effect that made you sickened. On a success the value drops by 1, or by 2 on a critical success.`
} satisfies EffectModule;
