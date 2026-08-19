import express from "express";
import {
    listSavedBattles,
    getSavedBattle,
    createSavedBattle,
    updateSavedBattle,
    deleteSavedBattle,
    shareSavedBattle,
    unshareSavedBattle,
} from "../controllers/savedBattleController.js";

const router = express.Router();

router.get("/", listSavedBattles);
router.post("/", createSavedBattle);
router.get("/:id", getSavedBattle);
router.put("/:id", updateSavedBattle);
router.delete("/:id", deleteSavedBattle);
router.post("/:id/share", shareSavedBattle);
router.delete("/:id/share", unshareSavedBattle);

export default router;
