import express from "express";
import { actionModules } from "../modules/actions/actionModules/actionModules.js";
import { featureActions } from "../modules/classFeatures/featureActions/featureActions.js";
import { fetchAllEffects } from "../controllers/effectsController.js";
import { offGuardEffects } from "../modules/effects/effectModules/effectModules.js";
import { fetchActions, addAction, updateAction, deleteAction } from "../controllers/actionController.js";
import { traitModules } from "../modules/actions/traitModules/traitModules.js";
import { DAMAGE_TYPES, DAMAGE_CATEGORIES } from "../data/damageTypes.js";
import { CLASS_FEATURES } from "../data/classFeatures.js";

const router = express.Router();

//Static routes declared before /:id to prevent shadowing
router.get("/globalActions", (_req, res) => res.json(actionModules));
//Feature/style-granted actions (Rage, Dirty Trick, ...); the frontend shows the ones the character's class grants
router.get("/featureActions", (_req, res) => res.json(featureActions));
router.get("/globalOffGuardEffects", (_req, res) => res.json(offGuardEffects));
/*
    The class registry as data. The frontend keeps a hand-copy for the character sheet and the rider
    modal, which is a known drift hazard both files warn about; serving the table is the half of that
    hazard worth removing, since the table is what gets edited whenever a class is added and the
    predicates around it have not changed. The plan editor reads only this one.
*/
router.get("/classFeatures", (_req, res) => res.json(CLASS_FEATURES));
router.get("/effects", fetchAllEffects);

//Trait definitions: omit resolve (function, not JSON-serializable); render is a plain data object or null
router.get("/traitModules", (_req, res) => {
    const serializable = Object.fromEntries(
        Object.entries(traitModules).map(([key, { label, render, effects }]) => [key, { label, render, effects }])
    );
    res.json(serializable);
});
router.get("/damageTypes", (_req, res) => res.json(DAMAGE_TYPES));
//Immunity-only names (precision), served from the same place as the types so the two cannot drift
router.get("/damageCategories", (_req, res) => res.json(DAMAGE_CATEGORIES));

//Spells and weapons CRUD
router.get("/", fetchActions);
router.post("/", addAction);
router.put("/:id", updateAction);
router.delete("/:id", deleteAction);

export default router;
