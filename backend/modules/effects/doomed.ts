import type { EffectModule } from "../../types/effect.ts";

export default {
    name: "doomed",
    //PF2e: doomed lowers the dying value that kills from 4, so doomed 4 would be death itself
    maxLevel: 3,
    defaultDuration: { type: "manual" },
    description: `A powerful force has gripped your soul. Your maximum dying value is reduced by your doomed value, so a doomed 1 creature dies at dying 3 rather than dying 4. Your doomed value decreases by 1 each time you get a full night's rest.`
} satisfies EffectModule;
