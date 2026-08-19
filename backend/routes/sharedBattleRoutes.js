import express from "express";
import { getSharedBattle } from "../controllers/savedBattleController.js";

//Public, unauthenticated read of a shared battle: the share token in the path is the whole credential.
//Mounted outside tokenVerification in server.js, which is the point of it existing as its own router.
const router = express.Router();

router.get("/:token", getSharedBattle);

export default router;
