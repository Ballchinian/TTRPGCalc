import type { RequestHandler } from "express";
import { effectModules } from "../modules/effects/effectModules/effectModules.ts";

export const fetchAllEffects: RequestHandler = (_req, res) => {
    const effectsForFrontend = Object.values(effectModules).map((effect) => ({
        name: effect.name,
        maxLevel: effect.maxLevel ?? null,
        defaultDuration: effect.defaultDuration ?? { type: "manual" },
        offGuard: effect.offGuard ?? false,
        category: effect.category ?? "condition",
        traitFlatCheck: effect.traitFlatCheck ?? null,
        extraActions: effect.extraActions ?? 0,
        targetFlatCheck: effect.targetFlatCheck ?? null,
        description: effect.description ?? "",
    }));
    res.json(effectsForFrontend);
};
