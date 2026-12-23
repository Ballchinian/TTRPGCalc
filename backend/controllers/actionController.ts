import mongoose from "mongoose";
import type { RequestHandler } from "express";
import Action, { type StoredAction } from "../models/actionModel.ts";

//As the client sends it. The schema is what checks it, on save
type ActionBody = Partial<StoredAction>;

const { ValidationError } = mongoose.Error;
const isValidId = (id: string) => mongoose.Types.ObjectId.isValid(id);

//Everything a player may set, which leaves out whose action it is
const pickActionFields = ({ name, type, category, group, potency, striking, tradition, rank, heightening, check, traits, targetType, actionCost, basicSave, outcomes }: ActionBody) =>
    ({ name, type, category, group, potency, striking, tradition, rank, heightening, check, traits, targetType, actionCost, basicSave, outcomes });

export const fetchActions: RequestHandler = async (req, res) => {
    try {
        const actions = await Action.find({ playerID: req.userID }).lean();
        return res.json({
            weapons: actions.filter(a => a.category === "weapon"),
            spells: actions.filter(a => a.category === "spell"),
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to fetch actions" });
    }
};

export const addAction: RequestHandler<unknown, unknown, ActionBody> = async (req, res) => {
    try {
        const action = new Action({ playerID: req.userID, ...pickActionFields(req.body) });
        const saved = await action.save();
        return res.status(201).json(saved);
    } catch (err) {
        console.error(err);
        if (err instanceof ValidationError) return res.status(400).json({ message: err.message });
        return res.status(500).json({ message: "Failed to add action" });
    }
};

export const updateAction: RequestHandler<{ id: string }, unknown, ActionBody> = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidId(id)) return res.status(400).json({ message: "Invalid action ID" });
        const updatedAction = await Action.findOneAndUpdate(
            { _id: id, playerID: req.userID },
            { $set: pickActionFields(req.body) },
            { returnDocument: "after", runValidators: true }
        );
        if (!updatedAction) return res.status(404).json({ message: "Action not found" });
        return res.json(updatedAction);
    } catch (err) {
        console.error(err);
        if (err instanceof ValidationError) return res.status(400).json({ message: err.message });
        return res.status(500).json({ message: "Failed to update action" });
    }
};

export const deleteAction: RequestHandler<{ id: string }> = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidId(id)) return res.status(400).json({ message: "Invalid action ID" });
        const deleted = await Action.findOneAndDelete({ _id: id, playerID: req.userID });
        if (!deleted) return res.status(404).json({ message: "Action not found" });
        return res.json({ success: true });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to delete action" });
    }
};
