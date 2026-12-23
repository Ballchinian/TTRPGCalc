import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    //Stays valid until the current token is used, which proves the browser received it
    previousTokenHash: { type: String, index: true },
    remembered: { type: Boolean, required: true },
    //MongoDB deletes each session once this passes
    expiresAt: { type: Date, required: true, expires: 0 },
});

const Session = mongoose.model("Session", sessionSchema);
export default Session;
