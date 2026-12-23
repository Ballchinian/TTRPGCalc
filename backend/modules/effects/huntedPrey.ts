import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "hunted-prey",
    maxLevel: 1,
    category: "effect",
    defaultDuration: { type: "manual" },
    //Marker only: gates the Ranger's precision-edge autoRider (no stat effect of its own).
    description: `You are the ranger's hunted prey. With the precision hunter's edge, the ranger deals extra damage on the first Strike each turn against you.`,
} satisfies EffectModule;
