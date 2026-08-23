import express from "express";
import { planOptions } from "../controllers/planController.js";

const router = express.Router();

//What a plan line may legally carry, for this actor in this state
router.post("/options", planOptions);

export default router;
