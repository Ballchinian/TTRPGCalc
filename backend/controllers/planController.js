import Action from "../models/actionModel.js";
import Character from "../models/characterModel.js";
import { buildPlanOptions } from "../modules/encounter/planOptions.js";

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
