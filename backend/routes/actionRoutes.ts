import express from "express";
import { actionModules } from "../modules/actions/actionModules/actionModules.ts";
import { featureActions } from "../modules/classFeatures/featureActions/featureActions.ts";
import { fetchAllEffects } from "../controllers/effectsController.ts";
import { offGuardEffects } from "../modules/effects/effectModules/effectModules.ts";
import { fetchActions, addAction, updateAction, deleteAction } from "../controllers/actionController.ts";
import { traitModules } from "../modules/actions/traitModules/traitModules.ts";
import { DAMAGE_TYPES, DAMAGE_CATEGORIES } from "../data/damageTypes.ts";

const router = express.Router();

router.get("/globalActions", (_req, res) => res.json(actionModules));
router.get("/featureActions", (_req, res) => res.json(featureActions));
router.get("/globalOffGuardEffects", (_req, res) => res.json(offGuardEffects));
router.get("/effects", fetchAllEffects);

router.get("/traitModules", (_req, res) => {
    const serializable = Object.fromEntries(
        Object.entries(traitModules).map(([key, { label, render, effects }]) => [key, { label, render, effects }])
    );
    res.json(serializable);
});
router.get("/damageTypes", (_req, res) => res.json(DAMAGE_TYPES));
router.get("/damageCategories", (_req, res) => res.json(DAMAGE_CATEGORIES));

router.get("/", fetchActions);
router.post("/", addAction);
router.put("/:id", updateAction);
router.delete("/:id", deleteAction);

export default router;
