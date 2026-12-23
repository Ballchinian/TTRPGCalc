import { test } from "node:test";
import assert from "node:assert/strict";
import { collectStats } from "../../../../modules/resolveActionHelper/statsCollector.ts";
import { rollEntry, targetChar, actorChar } from "./fixtures.js";

test("collectStats: reports the die faces each outcome tier starts at", () => {
    //AC 22 against +14 needs an 8, so a 7 fails and an 18 crits
    const { rollOutcome } = collectStats([rollEntry()], "avg", [targetChar()], actorChar()).t1;
    assert.deepEqual(rollOutcome.thresholds, { cf: -2, f: 7, s: 8, cs: 18 });
});

test("collectStats: reports the multiple attack penalty that was applied", () => {
    const entry = rollEntry({
        rollModifier: { name: "strHit", value: 9, breakdown: [{ source: "MAP", valueChange: -5 }] },
    });
    const { rollOutcome } = collectStats([entry], "avg", [targetChar()], actorChar()).t1;
    assert.equal(rollOutcome.mapPenalty, 5);
});

test("collectStats: names the most likely outcome when no die was rolled", () => {
    const { rollOutcome } = collectStats([rollEntry()], "avg", [targetChar()], actorChar()).t1;
    assert.equal(rollOutcome.outcomeKey, undefined, "nothing was rolled");
    assert.equal(rollOutcome.avgOutcomeKey, "success", "50% success beats the other three");
});

test("collectStats: reports the rolled outcome instead once a die exists", () => {
    const entry = rollEntry({ diceResult: 18, outcomeKey: "criticalSuccess" });
    const { rollOutcome } = collectStats([entry], "luck", [targetChar()], actorChar()).t1;
    assert.equal(rollOutcome.outcomeKey, "criticalSuccess");
    assert.equal(rollOutcome.diceResult, 18);
    assert.equal(rollOutcome.avgOutcomeKey, undefined);
});

test("collectStats: keeps each target's figures apart", () => {
    const second = rollEntry({ id: "t2", name: "Kobold", rawDamage: 7 });
    const stats = collectStats([rollEntry({ rawDamage: 12 }), second], "avg", [targetChar(), targetChar([], { id: "t2", name: "Kobold" })], actorChar());
    assert.equal(stats.t1.rawDamage, 12);
    assert.equal(stats.t2.rawDamage, 7);
    assert.deepEqual(Object.keys(stats).sort(), ["t1", "t2"]);
});
