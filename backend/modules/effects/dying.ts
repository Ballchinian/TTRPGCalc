import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "dying",
    //Dying 4 is death; a recovery check moves the value rather than a duration doing it
    maxLevel: 4,
    defaultDuration: { type: "manual" },
    offGuard: true,
    description: `You're bleeding out or otherwise at death's door. You are unconscious, and if you ever reach dying 4 you die. At the start of each of your turns you attempt a recovery check against a DC of 10 plus your dying value to see whether the value goes up or down. Applied by hand: a creature is not dropped into dying at 0 HP on its own.`
} satisfies EffectModule;
