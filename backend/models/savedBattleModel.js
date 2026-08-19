import mongoose from "mongoose";

//A saved encounter: the serialized battle store + recap history, so a battle can be restored on any
//device and two can be compared. `data` is free-form (the frontend store shapes) so it evolves with
//the stores without schema churn. Up to MAX_SAVED_BATTLES per user is enforced in the controller.
const savedBattleSchema = new mongoose.Schema({
    ownerID: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    name: { type: String, required: true, minlength: 1, maxlength: 100 },
    //What the run was testing, in the user's words. Listed without loading `data` so a battle can be
    //identified from the list a week later, which a name alone rarely manages.
    notes: { type: String, maxlength: 1000, default: "" },
    tags: {
        type: [{ type: String, maxlength: 30 }],
        default: [],
        //Capped so the list stays readable and one battle cannot bloat the metadata-only listing
        validate: { validator: (v) => v.length <= 10, message: "A battle can carry at most 10 tags" },
    },
    /*
        Capability token for the read-only public view, absent when the battle is not shared. Left
        absent rather than defaulted to null on purpose: a sparse unique index skips missing fields but
        treats null as a value, so a default would make the second unshared battle collide with the first.
    */
    shareToken: { type: String, index: { unique: true, sparse: true } },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    /*
        Mirror of data.schemaVersion, which stays the authoritative copy because it travels with the
        blob. Lifted out here so listing battles can report the format without loading the blob, and
        so a record saved before versioning existed reads as 1 rather than unknown.
    */
    schemaVersion: { type: Number, default: 1, min: 1 },
}, { timestamps: true });

savedBattleSchema.index({ ownerID: 1 });

export default mongoose.model("SavedBattle", savedBattleSchema);
