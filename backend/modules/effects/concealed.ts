import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "concealed",
    maxLevel: 1,
    defaultDuration: { type: "manual" },
    //Rolled by whoever targets this creature, not by the creature itself
    targetFlatCheck: { dc: 5 },
    description: `You're difficult for one or more creatures to see, usually because of fog, dim light or a spell. A creature attacking you, or otherwise targeting you, must succeed at a DC 5 flat check or the attack misses. Concealed is not the same as cover: it does not raise your AC, it makes the attack fail outright.`
} satisfies EffectModule;
