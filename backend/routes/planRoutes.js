import express from "express";
import rateLimit from "express-rate-limit";
import {
    planOptions, runPlan, replayPlan, draftFromFight,
    listScenarios, getScenario, createScenario, updateScenario, deleteScenario,
} from "../controllers/planController.js";

const router = express.Router();

/*
    A thousand fights is the most expensive thing this app will do on one request, so it is the
    cheapest denial of service in it. Generous enough that sweeping an assumption across three values
    and comparing two plans is a normal afternoon, and nowhere near enough to hold the process down.
*/
const runLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many runs, please try again later." },
});

//What a plan line may legally carry, for this actor in this state
router.post("/options", planOptions);

//A played fight turned into a draft list, which is where an author starts rather than a blank pane
router.post("/draft", draftFromFight);
//N runs of a scenario, in process, one request
router.post("/run", runLimiter, runPlan);

/*
    One run of a scenario against the fight it was recorded from, diffed. One fight rather than a
    thousand, so it costs about what a resolve costs and is not held to the run limiter: an author
    fixing a plan a line at a time asks for this after every fix.
*/
router.post("/replay", replayPlan);
//Scenarios: the matchup a run is of. Declared before /:id so the static route is not shadowed.
router.get("/scenarios", listScenarios);
router.post("/scenarios", createScenario);
router.get("/scenarios/:id", getScenario);
router.put("/scenarios/:id", updateScenario);
router.delete("/scenarios/:id", deleteScenario);

export default router;
