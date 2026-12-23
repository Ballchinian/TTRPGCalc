import { test, describe } from "node:test";
import assert from "node:assert/strict";
import applyStatChanges from "../../../../modules/resolveActionHelper/statResolution.ts";
import { formatAction } from "../../../../modules/resolveActionHelper/formatAction.ts";
import { exactAvgOfDice } from "../../../../utility/diceUtils.ts";
import { mage, ogre, fighter, longsword, fear } from "./fixtures.js";

/*
    The numbers every later branches test leans on. Read off the first two steps of
    resolveActionHelper, which is where the odds and the unfloored average are decided: the HP it
    hands back is floored, so 9.35 would read as 9.
*/

const read = (actor, target, actionData) => {
    const adjustedTarget = applyStatChanges({}, target, actor.id);
    const adjustedActor = applyStatChanges({}, actor, target.id);
    const [entry] = formatAction("avg", adjustedActor, [adjustedTarget], { actionData }).entries;
    const damage = entry.effects
        .filter(e => e.type === "damage")
        .reduce((sum, e) => sum + exactAvgOfDice(e.number, e.avgMultiplier), 0);
    return { chances: entry.chanceOfOutcome, damage };
};

const percent = (chances) => Object.fromEntries(Object.entries(chances).map(([k, v]) => [k, Math.round(v * 100)]));

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

const withStats = (char, attributes) => ({ ...char, stats: { ...char.stats, attributes: { ...char.stats.attributes, ...attributes } } });

const frightenedBy = (char, value) => ({ ...char, effects: [{ slug: "frightened", value, duration: { type: "decrement" } }] });

describe("Fear on the ogre", () => {
    test("at DC 19 against Will +8 the ogre's save is 5 / 45 / 45 / 5", () => {
        assert.deepEqual(percent(read(mage(), ogre(), fear()).chances),
            { criticalSuccess: 5, success: 45, failure: 45, criticalFailure: 5 });
    });

    test("at DC 20 it is 5 / 40 / 45 / 10", () => {
        assert.deepEqual(percent(read(withStats(mage(), { dc: 20 }), ogre(), fear()).chances),
            { criticalSuccess: 5, success: 40, failure: 45, criticalFailure: 10 });
    });
});

describe("the fighter's longsword on the ogre", () => {
    test("against AC 18 the first Strike is 25 / 50 / 20 / 5 for 8.5", () => {
        const { chances, damage } = read(fighter(), ogre(), longsword());
        assert.deepEqual(percent(chances), { criticalSuccess: 25, success: 50, failure: 20, criticalFailure: 5 });
        close(damage, 8.5);
    });

    test("against AC 17, 16 and 15 it is 9.35, 10.2 and 11.05", () => {
        close(read(fighter(), withStats(ogre(), { ac: 17 }), longsword()).damage, 9.35);
        close(read(fighter(), withStats(ogre(), { ac: 16 }), longsword()).damage, 10.2);
        close(read(fighter(), withStats(ogre(), { ac: 15 }), longsword()).damage, 11.05);
    });

    test("frightened k takes k off the ogre's AC, so frightened 1, 2 and 3 give the same three numbers", () => {
        close(read(fighter(), frightenedBy(ogre(), 1), longsword()).damage, 9.35);
        close(read(fighter(), frightenedBy(ogre(), 2), longsword()).damage, 10.2);
        close(read(fighter(), frightenedBy(ogre(), 3), longsword()).damage, 11.05);
    });
});
