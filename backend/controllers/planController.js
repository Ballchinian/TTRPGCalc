import Action from "../models/actionModel.js";
import Character from "../models/characterModel.js";
import PlanScenario from "../models/planScenarioModel.js";
import { buildPlanOptions } from "../modules/encounter/planOptions.js";
import { normaliseScenario, scenarioProblems } from "../modules/encounter/scenario.js";
import { makeCatalog } from "../modules/encounter/catalog.js";
import { runScenario } from "../modules/encounter/run.js";
import { aggregate } from "../modules/encounter/aggregate.js";
import { replayDiff, MAX_TAKES } from "../modules/encounter/plan/replay.js";
import { draftPlan } from "../modules/encounter/plan/recorder.js";
import { planProblems } from "../modules/encounter/plan/select.js";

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
    A played fight, drafted into a priority list.

    This is where the app's plans come from, and it is the editor's front door: authoring twelve lines
    from a blank pane is the forty five minutes that makes the whole mode a cul-de-sac, and being
    handed a list off a fight already played is the ninety seconds that does not.

    Scoped to one character rather than to a scenario, because drafting is what happens before there is
    a scenario. The recording is one fight and everything in it that this character did not do is
    somebody else's plan, so the takes are filtered to theirs and the rest ignored.
*/
export const draftFromFight = async (req, res) => {
    try {
        const { characterId, takes = [] } = req.body ?? {};
        if (typeof characterId !== "string") return res.status(400).json({ message: "Missing characterId" });
        if (!Array.isArray(takes) || takes.length === 0) {
            return res.status(400).json({ message: "Nothing was recorded, so there is nothing to draft from" });
        }
        if (takes.length > MAX_TAKES) {
            return res.status(400).json({ message: `At most ${MAX_TAKES} recorded actions` });
        }

        const character = await Character.findOne({ _id: characterId, playerID: req.userID }).lean();
        if (!character) return res.status(404).json({ message: "Character not found" });

        const ownedActions = await Action.find({ playerID: req.userID }).lean();
        const catalog = makeCatalog({
            weapons: ownedActions.filter(a => a.category === "weapon"),
            spells: ownedActions.filter(a => a.category === "spell"),
        });

        const mine = takes.filter(t => t.actorSourceID === characterId);
        const draft = draftPlan(mine, { catalog, classOption: character.classOption ?? null });

        return res.json({
            ...draft,
            //How much of the recording was this character's, so a draft off two actions says so
            of: mine.length,
            //Reported rather than refused: a draft is offered to an author, who is the one who fixes it
            problems: planProblems(draft.plan, { catalog, advisories: false }),
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to draft a plan" });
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

/*
    The scenario a run or a replay is of, with the characters and the actions to build it out of.

    The request sends ids, never payloads: two full character sheets plus foes would run at the app's
    50kb body limit, and the same owner scope the live resolver refetches under is kept by fetching
    here rather than by trusting what was posted (planModeDesign D6).
*/
const loadScenario = async ({ userID, scenarioId, posted }) => {
    let source = posted;
    if (typeof scenarioId === "string") {
        const doc = await PlanScenario.findOne({ _id: scenarioId, ownerID: userID }).lean();
        if (!doc) return { error: { status: 404, body: { message: "Scenario not found" } } };
        source = doc.data;
    }
    if (!source) return { error: { status: 400, body: { message: "Send a scenarioId or a scenario" } } };

    const scenario = normaliseScenario(source);
    const slots = [...scenario.heroes, ...scenario.foes];

    /*
        One database read for the whole batch, not one per resolve. The live path refetches the action
        per resolve so a client cannot inject a payload into the resolver; twenty thousand resolves
        cannot each do that, so the scope is kept and the reads are not.
    */
    const [characters, ownedActions] = await Promise.all([
        Character.find({ _id: { $in: slots.map(s => s.characterId).filter(Boolean) }, playerID: userID }).lean(),
        Action.find({ playerID: userID }).lean(),
    ]);

    //Actions belong to the player rather than to a character, so every slot reads the same shelf
    const catalog = makeCatalog({
        weapons: ownedActions.filter(a => a.category === "weapon"),
        spells: ownedActions.filter(a => a.category === "spell"),
    });

    return {
        scenario,
        charactersById: Object.fromEntries(characters.map(ch => [ch._id.toString(), ch])),
        catalogsBySlot: Object.fromEntries(slots.map(s => [s.id, catalog])),
    };
};

/*
    A thousand fights from one request.

    The caps are the server's and they are reported rather than clamped. A run silently cut from 5000
    to 2000 is a different answer than the one asked for, and nothing on the readout would say so.
*/
export const runPlan = async (req, res) => {
    try {
        const { scenarioId, scenario: posted, keepRun = null } = req.body ?? {};

        const loaded = await loadScenario({ userID: req.userID, scenarioId, posted });
        if (loaded.error) return res.status(loaded.error.status).json(loaded.error.body);
        const { scenario, charactersById, catalogsBySlot } = loaded;

        const problems = scenarioProblems(scenario, { catalogsBySlot });
        if (problems.length) return res.status(400).json({ message: "Scenario is not runnable", problems });

        const batch = runScenario({
            scenario, charactersById, catalogsBySlot,
            keepRun: Number.isInteger(keepRun) ? keepRun : null,
        });
        if (batch.missing.length) {
            return res.status(400).json({
                message: "Scenario is not runnable",
                problems: batch.missing.map(id => `${id}: the character in this slot is not one of yours`),
            });
        }
        if (batch.ran === 0) {
            return res.status(500).json({ message: "No run finished", problems: batch.failures.map(f => f.message) });
        }

        return res.json({ ...aggregate({ scenario, batch }), run: batch.kept });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to run the scenario" });
    }
};

/*
    One fight, replayed against the recording it came from.

    A diagnostic rather than a run, and priced like one: a single fight, so it carries no run limiter
    and an author fixing a plan a line at a time can ask it as often as they ask for a resolve.

    The takes are the only thing in plan mode a client sends as data rather than as an id, and they are
    read as three things: which slot acted, what it was asked for, and what its rolls came to. Nothing
    in them reaches the resolver except through a line the plan validator has already walked, which is
    what the numeric check on the recorded bonuses is for.
*/
export const replayPlan = async (req, res) => {
    try {
        const { scenarioId, scenario: posted, takes = [] } = req.body ?? {};

        const loaded = await loadScenario({ userID: req.userID, scenarioId, posted });
        if (loaded.error) return res.status(loaded.error.status).json(loaded.error.body);

        /*
            The scenario's own storage rules are not checked here, and deliberately: a replay is
            usually of a scenario mid-authoring, whose slots carry no plan at all because the whole
            point is to draft one from the recording. What is checked is every plan it is about to
            fire, which replayDiff does itself.
        */
        const result = replayDiff({ ...loaded, takes });
        if (!result.ran) return res.status(400).json({ message: "Nothing to replay", problems: result.problems });

        return res.json(result);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to replay the recording" });
    }
};