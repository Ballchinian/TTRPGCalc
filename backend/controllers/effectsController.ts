import type { RequestHandler } from "express";
import { effectModules } from "../modules/effects/effectModules/effectModules.ts";

export const fetchAllEffects: RequestHandler = (_req, res) => {
    const effectsForFrontend = Object.values(effectModules).map((effect) => ({
        name: effect.name,
        maxLevel: effect.maxLevel ?? null,
        defaultDuration: effect.defaultDuration ?? { type: "manual" },
        offGuard: effect.offGuard ?? false,
        //"condition" = formal PF2e condition; "effect"/"stance" = class state (UI badge distinction)
        category: effect.category ?? "condition",
        //trait-gated flat check this condition imposes on the afflicted creature's actions (e.g. grabbed -> manipulate DC 5)
        traitFlatCheck: effect.traitFlatCheck ?? null,
        //extra actions the condition hands out at the start of a turn (quickened)
        extraActions: effect.extraActions ?? 0,
        //flat check forced on whoever targets this creature (concealed DC 5, hidden DC 11)
        targetFlatCheck: effect.targetFlatCheck ?? null,
        description: effect.description ?? "",
    }));
    res.json(effectsForFrontend);
};
