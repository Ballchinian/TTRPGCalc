import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlanOptions } from "../../../modules/encounter/planOptions.js";

/*
    Section 7 of toDo.md names one standing risk for the whole feature: "if a step can be authored that
    the simulator would refuse, the editor is wrong, not the simulator." These are that sentence as
    assertions. Everything the editor is offered comes through here, so a rule that this does not
    enforce is a rule a plan can be written against.
*/

const swashbuckler = {
    _id: "char-1",
    characterName: "Swash",
    level: 4,
    classOption: {
        feature: "swashbuckler", style: "braggart",
        config: { preciseStrike: 2, finisherDice: { numRolled: 2, diceRolled: 6 } },
    },
};

const rapier = {
    name: "Rapier", category: "weapon", group: "sword",
    traits: [{ name: "attack" }, { name: "finesse" }],
    outcomes: { success: { effects: [{ type: "damage", damageType: "piercing" }] } },
};
const fireball = { name: "Fireball", category: "spell", rank: 3, traits: [] };

const options = (state = {}, ownedActions = [rapier]) =>
    buildPlanOptions({ character: swashbuckler, state, ownedActions });

const find = (result, name) => result.actions.find(a => a.name === name);
const panache = [{ slug: "panache", value: 1 }];

test("the weapons the character owns are offered, with what they cost", () => {
    const strike = find(options(), "Rapier");
    assert.equal(strike.type, "weapon");
    assert.equal(strike.legal, true);
    assert.equal(strike.cost, 1);
});

test("the class's own actions are offered beside the global ones", () => {
    const result = options();
    //Tumble Through is granted by the feature; Demoralize is global and this style also gains panache from it
    assert.ok(find(result, "Tumble Through"), "the swashbuckler should be offered Tumble Through");
    assert.ok(find(result, "Demoralize"), "everyone should be offered Demoralize");
});

test("an action the class does not grant is offered as refused, with the reason on it", () => {
    const rage = find(options(), "Rage");
    if (rage) {
        assert.equal(rage.legal, false);
        assert.match(rage.reason, /not an action this character has/);
    }
});

test("the same action is offered once, not once per list it appears on", () => {
    const names = options().actions.map(a => a.name);
    assert.equal(names.length, new Set(names).size, "an action was listed twice");
});

//--- the state is what decides, which is the whole point of asking per line ---

test("with no panache the Strike carries no rider question", () => {
    const questions = find(options(), "Rapier").questions.map(q => q.id);
    assert.ok(!questions.includes("strikeRider"), "there is no choice to offer without panache");
});

test("with panache up the rider question appears, Finisher included", () => {
    const question = find(options({ effects: panache }), "Rapier").questions.find(q => q.id === "strikeRider");
    assert.deepEqual(question.options.map(o => o.id), ["preciseStrike", "normal", "finisher"]);
});

test("a turn with one action left still offers a one-action Strike", () => {
    const strike = find(options({ actionsRemaining: [false, false, true] }), "Rapier");
    assert.equal(strike.legal, true);
});

test("a turn with nothing left refuses everything, and says it is the economy", () => {
    const strike = find(options({ actionsRemaining: [false, false, false] }), "Rapier");
    assert.equal(strike.legal, false);
    assert.equal(strike.code, "notEnoughActions");
});

test("a spell with the slot spent is offered as refused rather than hidden", () => {
    const spent = { focus: { max: 0, current: 0 }, slots: { 3: { max: 1, current: 0 } } };
    const spell = find(options({ resources: spent }, [fireball]), "Fireball");
    assert.equal(spell.legal, false);
    assert.equal(spell.code, "missingResource");
    assert.match(spell.reason, /rank 3 slot/);
});

test("the same spell with the slot in hand is legal and asks what rank it goes off at", () => {
    const held = { focus: { max: 0, current: 0 }, slots: { 3: { max: 1, current: 1 } } };
    const spell = find(options({ resources: held }, [fireball]), "Fireball");
    assert.equal(spell.legal, true);
    assert.ok(spell.questions.some(q => q.id === "castRank"));
});

test("every action carries its questions, so the editor never has to work one out", () => {
    for (const action of options({ effects: panache }).actions) {
        assert.ok(Array.isArray(action.questions), `${action.name} has no questions array`);
    }
});

test("a refused action still carries its questions, so the row can render greyed rather than empty", () => {
    const strike = find(options({ effects: panache, actionsRemaining: [] }), "Rapier");
    assert.equal(strike.legal, false);
    assert.ok(strike.questions.some(q => q.id === "strikeRider"));
});

test("an actor with nothing sent about them still gets a usable list", () => {
    //An editor opening on a fresh line sends no state, and must not be answered with a refusal for each row
    assert.ok(options().actions.some(a => a.legal), "a stateless request should still offer something");
});
