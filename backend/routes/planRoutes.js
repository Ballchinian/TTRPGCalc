import express from "express";
import {
    planOptions, listScenarios, getScenario, createScenario, updateScenario, deleteScenario,
} from "../controllers/planController.js";

const router = express.Router();

//What a plan line may legally carry, for this actor in this state
router.post("/options", planOptions);

//Scenarios: the matchup a run is of. Declared before /:id so the static route is not shadowed.
router.get("/scenarios", listScenarios);
router.post("/scenarios", createScenario);
router.get("/scenarios/:id", getScenario);
router.put("/scenarios/:id", updateScenario);
router.delete("/scenarios/:id", deleteScenario);

export default router;
