import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
    QUESTIONS, questionsFor, unansweredFor, rideAnswers, questionById, REQUEST_INFRASTRUCTURE,
} from "../../../modules/encounter/questions.js";

const swashbuckler = (overrides = {}) => ({
    id: "a1", critSpec: false, effects: [{ slug: "panache", value: 1 }], spentRiders: [], mapAttacks: 0,
    classOption: { feature: "swashbuckler", style: "braggart", config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } } },
    ...overrides,
});

const damageOutcome = (type) => ({ success: { effects: [{ type: "damage", damageType: type }] } });

const rapier = {
    name: "Rapier", category: "weapon", group: "sword",
    traits: [{ name: "attack" }, { name: "finesse" }],
    outcomes: damageOutcome("piercing"),
};
const bastardSword = {
    name: "Bastard Sword", category: "weapon", group: "sword",
    traits: [{ name: "attack" }, { name: "two-hand", data: { die: "d12" } }],
    outcomes: damageOutcome("slashing"),
};
const bow = {
    name: "Shortbow", category: "weapon", group: "bow",
    traits: [{ name: "attack" }], outcomes: damageOutcome("piercing"),
};
const trident = {
    name: "Trident", category: "weapon", group: "spear",
    traits: [{ name: "attack" }, { name: "versatile", data: { damageType: "slashing" } }],
    outcomes: damageOutcome("piercing"),
};
const lance = {
    name: "Lance", category: "weapon", group: "spear",
    traits: [{ name: "attack" }, { name: "jousting", data: { die: "d8" } }],
    outcomes: damageOutcome("piercing"),
};
const fireball = { name: "Fireball", category: "spell", rank: 3, traits: [] };
const cantrip = { name: "Ray of Frost", category: "spell", rank: 0, traits: [] };

const idsFor = (action, actor) => questionsFor(action, actor).map(q => q.id);

//--- which question applies to what ---

test("a weapon with a live rider is asked which Strike this is", () => {
    assert.ok(idsFor(rapier, swashbuckler()).includes("strikeRider"));
});

test("the same weapon with the condition gone is not asked, because there is no choice", () => {
    assert.ok(!idsFor(rapier, swashbuckler({ effects: [] })).includes("strikeRider"));
});

test("only a weapon whose dice change with the grip is asked about hands", () => {
    assert.ok(idsFor(bastardSword, swashbuckler()).includes("grip"));
    assert.ok(!idsFor(rapier, swashbuckler()).includes("grip"));
});

test("only something thrown or shot is asked which increment it was taken at", () => {
    assert.ok(idsFor(bow, swashbuckler()).includes("rangeIncrement"));
    assert.ok(!idsFor(rapier, swashbuckler()).includes("rangeIncrement"));
});

test("a versatile weapon offers its two damage types and defaults to the printed one", () => {
    const question = questionsFor(trident, swashbuckler()).find(q => q.id === "versatileDamageType");
    assert.deepEqual(question.options.map(o => o.id), ["piercing", "slashing"]);
    assert.equal(question.default, "piercing");
});

test("jousting asks whether the 10 feet were moved, and nothing else does", () => {
    assert.ok(idsFor(lance, swashbuckler()).includes("movedBeforeStrike"));
    assert.ok(!idsFor(rapier, swashbuckler()).includes("movedBeforeStrike"));
});

test("a ranked spell is asked what rank it goes off at; a cantrip is not", () => {
    const question = questionsFor(fireball, swashbuckler()).find(q => q.id === "castRank");
    assert.equal(question.default, 3);
    assert.deepEqual(question.options.map(o => o.id), [3, 4, 5, 6, 7, 8, 9, 10]);
    assert.ok(!idsFor(cantrip, swashbuckler()).includes("castRank"));
});

test("crit spec follows the character's own toggle and is never a control", () => {
    assert.ok(!idsFor(rapier, swashbuckler()).includes("critSpecGroup"));
    const question = questionsFor(rapier, swashbuckler({ critSpec: true })).find(q => q.id === "critSpecGroup");
    assert.equal(question.derived, true);
    assert.equal(question.default, "sword");
});

test("a spent flourish is offered with its reason rather than dropped from the options", () => {
    const fighter = { spentRiders: ["trait:flourish"], effects: [], mapAttacks: 0, classOption: { feature: "fighter", config: {} } };
    const sword = { name: "Longsword", category: "weapon", group: "sword", traits: [{ name: "attack" }], outcomes: damageOutcome("slashing") };
    const option = questionsFor(sword, fighter).find(q => q.id === "strikeRider").options.find(o => o.id === "powerAttack");
    assert.equal(option.disabled, true);
    assert.match(option.reason, /one flourish action per turn/);
});

//--- the rule that a plan never gets a silent default ---

test("unansweredFor names what a line is missing rather than filling it in", () => {
    assert.deepEqual(unansweredFor(rapier, swashbuckler(), {}), ["strikeRider"]);
    assert.deepEqual(unansweredFor(rapier, swashbuckler(), { strikeRider: "finisher" }), []);
    //A trident is a spear, so the swashbuckler's finesse filter declines it and only the type is open
    assert.deepEqual(unansweredFor(trident, swashbuckler(), {}), ["versatileDamageType"]);
});

test("a derived question is never reported as missing, because nobody is being asked", () => {
    assert.ok(!unansweredFor(rapier, swashbuckler({ critSpec: true }), {}).includes("critSpecGroup"));
});

test("an answer of false or zero counts as answered", () => {
    assert.deepEqual(unansweredFor(lance, swashbuckler({ effects: [] }), { movedBeforeStrike: false }), []);
});

//--- answers turn back into the request the resolver already reads ---

test("rideAnswers builds the body the controller destructures", () => {
    const payload = rideAnswers({ strikeRider: "finisher", grip: "two", rangeIncrement: 3 }, rapier, swashbuckler());
    assert.deepEqual(payload.strikeRider, { optionId: "finisher" });
    assert.equal(payload.grip, "two");
    assert.equal(payload.rangeIncrement, 3);
});

test("a derived answer fills itself in, so no line has to carry it", () => {
    const payload = rideAnswers({}, rapier, swashbuckler({ critSpec: true }));
    assert.equal(payload.critSpecGroup, "sword");
});

test("an already-shaped rider answer is passed through unchanged", () => {
    assert.deepEqual(rideAnswers({ strikeRider: { optionId: "normal" } }).strikeRider, { optionId: "normal" });
});

//--- the guard: an unregistered parameter fails the build, not the analysis ---

test("every parameter the controller reads off the request body is registered", () => {
    /*
        Read out of the source rather than asserted by hand, because a hand-kept list is the thing
        that drifts. Add a field to the destructure in resolveAction without adding a question, and
        this fails here rather than showing up as a distribution that is quietly wrong.
    */
    const controller = readFileSync(
        fileURLToPath(new URL("../../../controllers/battleController.js", import.meta.url)), "utf8",
    );
    const match = controller.match(/const\s*\{([^}]*)\}\s*=\s*req\.body/);
    assert.ok(match, "could not find the destructure of req.body in battleController");

    const read = match[1].split(",").map(s => s.trim().split(/[:=]/)[0].trim()).filter(Boolean);
    const registered = new Set([...QUESTIONS.map(q => q.id), ...REQUEST_INFRASTRUCTURE]);
    const unregistered = read.filter(name => !registered.has(name));

    assert.deepEqual(unregistered, [],
        `these reach the resolver with nothing in the registry to answer them: ${unregistered.join(", ")}`);
});

test("every registered question is one the controller actually reads", () => {
    //The other direction: a question nobody rides is a control that does nothing
    const controller = readFileSync(
        fileURLToPath(new URL("../../../controllers/battleController.js", import.meta.url)), "utf8",
    );
    const read = new Set(controller.match(/const\s*\{([^}]*)\}\s*=\s*req\.body/)[1]
        .split(",").map(s => s.trim().split(/[:=]/)[0].trim()));
    const orphans = QUESTIONS.map(q => q.id).filter(id => !read.has(id));
    assert.deepEqual(orphans, [], `registered but never read: ${orphans.join(", ")}`);
});

test("every question can answer all four of the things asked of it", () => {
    for (const q of QUESTIONS) {
        assert.equal(typeof q.appliesTo, "function", `${q.id} has no appliesTo`);
        assert.equal(typeof q.options, "function", `${q.id} has no options`);
        assert.equal(typeof q.default, "function", `${q.id} has no default`);
        assert.equal(typeof q.ride, "function", `${q.id} has no ride`);
        assert.ok(q.label, `${q.id} has no label`);
        assert.equal(questionById(q.id), q);
    }
});
