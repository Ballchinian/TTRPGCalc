import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "controlled",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    description: `Someone else is making your decisions for you, usually because you're commanded or magically dominated. The controller dictates how you act and can make you use any of your actions, including attacks, reactions, or even Delay.`
} satisfies EffectModule;
