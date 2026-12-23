import { test } from "node:test";
import assert from "node:assert/strict";
import { rollOutcomes } from "../../../modules/resolveActionHelper/rollOutcomes.ts";

const chanceOfOutcome = { criticalSuccess: 0.15, success: 0.5, failure: 0.3, criticalFailure: 0.05 };
const roll = (extra) => ({ id: "t1", actionType: "roll", chanceOfOutcome, ...extra });

test("rollOutcomes: names the likeliest outcome when no die was rolled", () => {
    const { rollOutcome } = rollOutcomes([roll()]).t1;
    assert.equal(rollOutcome.outcomeKey, undefined);
    assert.equal(rollOutcome.avgOutcomeKey, "success");
});

test("rollOutcomes: names the rolled outcome once a die exists, however unlikely", () => {
    const { rollOutcome } = rollOutcomes([roll({ outcomeKey: "criticalFailure" })]).t1;
    assert.equal(rollOutcome.outcomeKey, "criticalFailure");
    assert.equal(rollOutcome.avgOutcomeKey, undefined);
});

test("rollOutcomes: keeps targets apart and leaves out an action nobody rolled for", () => {
    const outcomes = rollOutcomes([roll(), roll({ id: "t2", outcomeKey: "failure" }), { id: "t3", actionType: "automatic" }]);
    assert.deepEqual(Object.keys(outcomes), ["t1", "t2"]);
    assert.equal(outcomes.t2.rollOutcome.outcomeKey, "failure");
});
