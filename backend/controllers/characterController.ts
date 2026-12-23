import mongoose from "mongoose";
import type { RequestHandler } from "express";
import Character, { type CharacterRecord } from "../models/characterModel.ts";

//As the client sends it. The schema is what checks it, on save
type CharacterBody = Partial<CharacterRecord>;

const CLOUDINARY_RE = /^https:\/\/res\.cloudinary\.com\//;
const isValidId = (id: string) => mongoose.Types.ObjectId.isValid(id);

//Everything a player may set, which leaves out whose character it is
const pickCharacterFields = ({ characterName, level, stats, image, resistances, weaknesses, immunities, classOption, builder, resources }: CharacterBody) =>
    ({ characterName, level, stats, image, resistances, weaknesses, immunities, classOption, builder, resources });

export const fetchCharacters: RequestHandler = async (req, res) => {
    try {
        const characters = await Character.find({ playerID: req.userID }).lean();
        return res.json(characters);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Get Character failure" });
    }
};

export const createCharacter: RequestHandler<unknown, unknown, CharacterBody> = async (req, res) => {
    try {
        const fields = pickCharacterFields(req.body);
        if (fields.image && !CLOUDINARY_RE.test(fields.image)) {
            return res.status(400).json({ message: "Invalid image URL" });
        }
        const newCharacter = new Character({ playerID: req.userID, ...fields });
        const saved = await newCharacter.save();
        return res.status(201).json(saved);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Create Character failure" });
    }
};

export const updateCharacter: RequestHandler<{ id: string }, unknown, CharacterBody> = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid character ID" });
        const fields = pickCharacterFields(req.body);
        if (fields.image && !CLOUDINARY_RE.test(fields.image)) {
            return res.status(400).json({ message: "Invalid image URL" });
        }
        const updatedCharacter = await Character.findOneAndUpdate(
            { _id: req.params.id, playerID: req.userID },
            { $set: fields },
            { returnDocument: "after", runValidators: true }
        );
        if (!updatedCharacter) return res.status(404).json({ message: "Character not found" });
        return res.json(updatedCharacter);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Update Character failure" });
    }
};

export const deleteCharacter: RequestHandler<{ id: string }> = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid character ID" });
        const deleted = await Character.findOneAndDelete({ _id: req.params.id, playerID: req.userID });
        if (!deleted) return res.status(404).json({ message: "Character not found" });
        return res.json({ success: true });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Delete Character failure" });
    }
};