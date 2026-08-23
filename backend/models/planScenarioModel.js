import mongoose from "mongoose";

/*
    A scenario: the matchup a plan mode run is of. Not the plan, because the questions people ask are
    about a matchup and a plan is one side of it.

    Its own collection rather than a field on a saved battle. A scenario outlives the fight that
    drafted it and is compared against other scenarios, and `savedBattle.data` is already the largest
    thing this app writes. `data` is Mixed for the same reason it is there: the shapes are the
    engine's and they will move, and a schema that has to be migrated every time a clause is added is
    a schema that stops clauses being added.
*/
const planScenarioSchema = new mongoose.Schema({
    ownerID: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    name: { type: String, required: true, minlength: 1, maxlength: 100 },
    //What the run was asking, in the user's words. Listed without loading `data`, so a scenario can be
    //identified from the list a week later, which a name alone rarely manages.
    notes: { type: String, maxlength: 1000, default: "" },
    /*
        The seed the runs are drawn from, kept out of `data` because it is the one field that decides
        whether two scenarios are comparable, and the listing has to be able to say so.
    */
    seed: { type: Number, default: 1, min: 0, max: 2147483647 },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    /*
        Mirror of data.schemaVersion, which stays the authoritative copy because it travels with the
        blob. Lifted out so listing can report the format without loading it.
    */
    schemaVersion: { type: Number, default: 1, min: 1 },
}, { timestamps: true });

planScenarioSchema.index({ ownerID: 1 });

export default mongoose.model("PlanScenario", planScenarioSchema);
