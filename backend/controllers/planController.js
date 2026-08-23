import Action from "../models/actionModel.js";
import Character from "../models/characterModel.js";
import PlanScenario from "../models/planScenarioModel.js";
import { buildPlanOptions } from "../modules/encounter/planOptions.js";
import { normaliseScenario, scenarioProblems } from "../modules/encounter/scenario.js";

/*
    Everything a plan line may carry, for one actor in one state. The deciding is in
    modules/encounter/planOptions.js so it can be tested without a database; this fetches what that
    needs, scoped to the requester the same way resolveAction scopes its refetch.
*/
export const planOptions = async (req, res) => {
    try {
        const { characterId, state = {} } = req.body ?? {};
        if (typeof characterId !== "string") {
            return res.status(400).json({ message: "Missing characterId" });
        }

        const character = await Character.findOne({ _id: characterId, playerID: req.userID }).lean();
        if (!character) return res.status(404).json({ message: "Character not found" });

        const ownedActions = await Action.find({ playerID: req.userID }).lean();
        return res.json(buildPlanOptions({ character, state, ownedActions }));
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to build plan options" });
    }
};

/*
    Scenario storage. Mirrors savedBattleController's shape: a metadata-only listing so a scenario can
    be identified without loading its plans, and a cap per user so one account cannot fill the
    collection.
*/

const MAX_SCENARIOS = 50;

const listable = (doc) => ({
    id: doc._id, name: doc.name, notes: doc.notes, seed: doc.seed,
    schemaVersion: doc.schemaVersion, updatedAt: doc.updatedAt,
});

export const listScenarios = async (req, res) => {
    try {
        const docs = await PlanScenario.find({ ownerID: req.userID })
            .select("name notes seed schemaVersion updatedAt")
            .sort({ updatedAt: -1 })
            .lean();
        return res.json(docs.map(listable));
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to list scenarios" });
    }
};

export const getScenario = async (req, res) => {
    try {
        const doc = await PlanScenario.findOne({ _id: req.params.id, ownerID: req.userID }).lean();
        if (!doc) return res.status(404).json({ message: "Scenario not found" });
        return res.json({ ...listable(doc), data: doc.data });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to load scenario" });
    }
};

/*
    Refused with the whole list of what is wrong rather than the first thing, because an author fixing
    one problem at a time is an author making four round trips. Action names are not checked here: an
    editor mid-edit may reference a weapon that has not been built yet, and a run checks them.
*/
const validated = (body) => {
    const scenario = normaliseScenario(body?.data ?? body);
    const problems = scenarioProblems(scenario);
    return { scenario, problems };
};

export const createScenario = async (req, res) => {
    try {
        const count = await PlanScenario.countDocuments({ ownerID: req.userID });
        if (count >= MAX_SCENARIOS) {
            return res.status(409).json({ message: `At most ${MAX_SCENARIOS} scenarios; delete one first` });
        }
        const { scenario, problems } = validated(req.body);
        if (problems.length) return res.status(400).json({ message: "Scenario is not runnable", problems });

        const saved = await new PlanScenario({
            ownerID: req.userID,
            name: scenario.name,
            notes: req.body?.notes ?? "",
            seed: scenario.seed,
            schemaVersion: scenario.schemaVersion,
            data: scenario,
        }).save();
        return res.status(201).json({ ...listable(saved), data: saved.data });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to save scenario" });
    }
};

export const updateScenario = async (req, res) => {
    try {
        const { scenario, problems } = validated(req.body);
        if (problems.length) return res.status(400).json({ message: "Scenario is not runnable", problems });

        const updated = await PlanScenario.findOneAndUpdate(
            { _id: req.params.id, ownerID: req.userID },
            {
                name: scenario.name,
                ...(req.body?.notes !== undefined && { notes: req.body.notes }),
                seed: scenario.seed,
                schemaVersion: scenario.schemaVersion,
                data: scenario,
            },
            { new: true },
        ).lean();
        if (!updated) return res.status(404).json({ message: "Scenario not found" });
        return res.json({ ...listable(updated), data: updated.data });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to update scenario" });
    }
};

export const deleteScenario = async (req, res) => {
    try {
        const deleted = await PlanScenario.findOneAndDelete({ _id: req.params.id, ownerID: req.userID });
        if (!deleted) return res.status(404).json({ message: "Scenario not found" });
        return res.status(204).end();
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to delete scenario" });
    }
};
