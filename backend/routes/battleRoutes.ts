import express from "express";
import { resolveAction } from "../controllers/battleController.ts";

const router = express.Router();

router.post("/", resolveAction);

export default router;
