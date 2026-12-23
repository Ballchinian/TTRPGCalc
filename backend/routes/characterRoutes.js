import express from "express";
import multer from "multer";
import { fetchCharacters, createCharacter, updateCharacter, deleteCharacter } from "../controllers/characterController.js";
import { parser, uploadToCloudinary } from "../config/cloudinary.js";

const router = express.Router();

router.post("/upload", (req, res, next) => {
    parser.single("image")(req, res, async (err) => {
        //Return 400 for multer errors (file type, file size) instead of propagating to global handler
        if (err instanceof multer.MulterError || err?.message?.startsWith("Invalid file type")) {
            return res.status(400).json({ error: err.message });
        }
        if (err) return next(err);
        if (!req.file) return res.status(400).json({ error: "No file uploaded" });
        try {
            //memoryStorage gives us req.file.buffer; stream it to Cloudinary for the hosted URL
            const url = await uploadToCloudinary(req.file.buffer);
            res.json({ url });
        } catch (uploadErr) {
            next(uploadErr);
        }
    });
});

router.get("/", fetchCharacters);
router.post("/", createCharacter);
router.put("/:id", updateCharacter);
router.delete("/:id", deleteCharacter);

export default router;