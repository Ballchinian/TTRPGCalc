import crypto from "crypto";
import mongoose from "mongoose";
import SavedBattle from "../models/savedBattleModel.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

/*
    Each user may keep this many saved battles at once; saving past the cap is rejected so the user
    deletes one deliberately rather than silently losing an old battle. Was 5, which ran out after two
    variants and a control: comparing runs is the point of saving them, so the cap has to sit well
    above the size of one experiment. The list endpoint never loads `data`, so the cost of the higher
    number is storage, not page weight.
*/
export const MAX_SAVED_BATTLES = 30;

//Reads the payload's own version stamp; anything saved before versioning existed is format 1
const versionOf = (data) => (Number.isFinite(data?.schemaVersion) ? data.schemaVersion : 1);

//Most tags a battle may carry, mirrored by the model's validator
const MAX_TAGS = 10;

/*
    Tags as the client sent them, trimmed, emptied of blanks, deduplicated case-insensitively and
    capped. Lowercased so "Fear" and "fear" group as one tag rather than reading as two.
*/
const cleanTags = (tags) => {
    if (!Array.isArray(tags)) return null;
    const seen = new Set();
    const cleaned = [];
    tags.forEach(raw => {
        if (typeof raw !== "string" || cleaned.length >= MAX_TAGS) return;
        const tag = raw.trim().toLowerCase().slice(0, 30);
        if (!tag || seen.has(tag)) return;
        seen.add(tag);
        cleaned.push(tag);
    });
    return cleaned;
};

const cleanNotes = (notes) => (typeof notes === "string" ? notes.trim().slice(0, 1000) : null);

//List metadata only (no heavy `data`) so the picker stays light; full data is fetched on load.
export const listSavedBattles = async (req, res) => {
    try {
        const battles = await SavedBattle.find({ ownerID: req.userID })
            .select("name notes tags shareToken createdAt updatedAt schemaVersion")
            .sort({ updatedAt: -1 })
            .lean();
        return res.json(battles);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to list saved battles" });
    }
};

export const getSavedBattle = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid battle ID" });
        const battle = await SavedBattle.findOne({ _id: req.params.id, ownerID: req.userID }).lean();
        if (!battle) return res.status(404).json({ message: "Saved battle not found" });
        return res.json(battle);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to load saved battle" });
    }
};

export const createSavedBattle = async (req, res) => {
    try {
        const { name, data, notes, tags } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: "A battle name is required" });
        if (!data || typeof data !== "object") return res.status(400).json({ message: "Battle data is required" });

        const count = await SavedBattle.countDocuments({ ownerID: req.userID });
        if (count >= MAX_SAVED_BATTLES) {
            return res.status(409).json({ message: `You can only keep ${MAX_SAVED_BATTLES} saved battles - delete one first.` });
        }
        const saved = await new SavedBattle({
            ownerID: req.userID,
            name: name.trim(),
            notes: cleanNotes(notes) ?? "",
            tags: cleanTags(tags) ?? [],
            data,
            schemaVersion: versionOf(data),
        }).save();
        return res.status(201).json({
            _id: saved._id, name: saved.name, notes: saved.notes, tags: saved.tags,
            createdAt: saved.createdAt, updatedAt: saved.updatedAt, schemaVersion: saved.schemaVersion,
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to save battle" });
    }
};

/*
    Overwrite an existing slot without consuming another of the saved-battle slots. Every field is
    optional and only what was sent is written, so this serves both resaving a loaded battle and
    editing a battle's notes or tags from the list without touching the recorded fight.
*/
export const updateSavedBattle = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid battle ID" });
        const { name, data, notes, tags } = req.body;
        const fields = {};
        if (name && name.trim()) fields.name = name.trim();
        const nextNotes = cleanNotes(notes);
        if (nextNotes !== null) fields.notes = nextNotes;
        const nextTags = cleanTags(tags);
        if (nextTags !== null) fields.tags = nextTags;
        //Version tracks the blob, so it is only rewritten when the blob itself is
        if (data && typeof data === "object") {
            fields.data = data;
            fields.schemaVersion = versionOf(data);
        }
        if (Object.keys(fields).length === 0) return res.status(400).json({ message: "Nothing to update" });

        const updated = await SavedBattle.findOneAndUpdate(
            { _id: req.params.id, ownerID: req.userID },
            { $set: fields },
            { new: true, runValidators: true }
        ).select("name notes tags createdAt updatedAt schemaVersion");
        if (!updated) return res.status(404).json({ message: "Saved battle not found" });
        return res.json(updated);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to update saved battle" });
    }
};

/*
    Turns on the read-only public view and returns the token addressing it. The token is the whole of
    the access check, so it is 16 random bytes rather than anything derived from the battle or the
    user: guessing one must not be possible, and it must not leak who owns the battle.

    Sharing twice returns the same token, so a link already handed out keeps working.
*/
export const shareSavedBattle = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid battle ID" });
        const battle = await SavedBattle.findOne({ _id: req.params.id, ownerID: req.userID });
        if (!battle) return res.status(404).json({ message: "Saved battle not found" });

        if (!battle.shareToken) {
            battle.shareToken = crypto.randomBytes(16).toString("hex");
            await battle.save();
        }
        return res.json({ shareToken: battle.shareToken });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to share saved battle" });
    }
};

//Revokes the link. $unset rather than setting null: the sparse unique index counts nulls as values.
export const unshareSavedBattle = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid battle ID" });
        const updated = await SavedBattle.findOneAndUpdate(
            { _id: req.params.id, ownerID: req.userID },
            { $unset: { shareToken: "" } },
        );
        if (!updated) return res.status(404).json({ message: "Saved battle not found" });
        return res.json({ success: true });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to unshare saved battle" });
    }
};

/*
    The public read of a shared battle. Unauthenticated by design: the token is the credential. Only
    what the read-only view renders is returned, and never the owner, so a link says nothing about
    whose battle it is.
*/
export const getSharedBattle = async (req, res) => {
    try {
        const token = req.params.token;
        if (typeof token !== "string" || !/^[a-f0-9]{32}$/.test(token)) {
            return res.status(400).json({ message: "Invalid share link" });
        }
        const battle = await SavedBattle.findOne({ shareToken: token })
            .select("name notes tags data schemaVersion createdAt updatedAt")
            .lean();
        if (!battle) return res.status(404).json({ message: "This share link is no longer valid." });
        return res.json(battle);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to load shared battle" });
    }
};

export const deleteSavedBattle = async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid battle ID" });
        const deleted = await SavedBattle.findOneAndDelete({ _id: req.params.id, ownerID: req.userID });
        if (!deleted) return res.status(404).json({ message: "Saved battle not found" });
        return res.json({ success: true });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to delete saved battle" });
    }
};
