import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { normaliseScenario, scenarioProblems, premisesOf, LIMITS } from "../../../modules/encounter/scenario.js";

/*
    A scenario is the matchup, not the plan. The distinction is what makes the class question
    answerable: a comparison is the same scenario with a different occupant in one slot and everything
    else held still, which is only expressible if the slot is the thing being addressed.
*/

const slot = (id, overrides = {}) => ({
    id, label: id, characterId: "char-1",
    plan: { lines: [{ id: `${id}-strike`, action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP" }] },
    ...overrides,
});

const scenario = (overrides = {}) => normaliseScenario({
    name: "Swash against a moderate 4",
    seed: 7,
    heroes: [slot("striker")],
    foes: [slot("foe-1", { characterId: "char-2" })],
    ...overrides,
});

describe("what a scenario fills in for itself", () => {
    test("the defaults are the ones the readout can defend", () => {
        const s = scenario();
        assert.equal(s.runs, 1000, "1000 runs puts the interval on a frequency at about 1.6 points");
        assert.equal(s.roundCap, 10);
        assert.equal(s.outRule, "zeroHP");
        assert.equal(s.initiative.mode, "rolled");
    });

    test("every assumption exists even when nobody declared one", () => {
        assert.deepEqual(Object.keys(scenario().assumptions).sort(),
            ["aoeCatches", "flanking", "inReach", "rangeIncrement", "spendsMoving"]);
    });

    test("its lines come back normalised, so a half-written line is still readable", () => {
        const s = scenario();
        assert.equal(s.heroes[0].plan.lines[0].onIllegal, "skip");
        assert.deepEqual(s.heroes[0].plan.lines[0].when, []);
    });
});

describe("what a scenario is refused for", () => {
    const problemsOf = (overrides) => scenarioProblems(scenario(overrides));

    test("a good one has nothing wrong with it", () => {
        assert.deepEqual(scenarioProblems(scenario()), []);
    });

    test("a fight needs both sides", () => {
        assert.ok(problemsOf({ foes: [] }).some(p => /something to fight/.test(p)));
        assert.ok(problemsOf({ heroes: [] }).some(p => /a side to be run from/.test(p)));
    });

    test("a slot with nobody in it is caught before the run is", () => {
        assert.ok(problemsOf({ heroes: [slot("striker", { characterId: null })] }).some(p => /no character/.test(p)));
    });

    test("two slots sharing an id would make a comparison meaningless", () => {
        assert.ok(problemsOf({ foes: [slot("striker", { characterId: "c2" })] }).some(p => /share the id/.test(p)));
    });

    test("the run count and the round cap are capped by the server, not by the client", () => {
        assert.ok(problemsOf({ runs: LIMITS.runs + 1 }).some(p => /runs has to be/.test(p)));
        assert.ok(problemsOf({ roundCap: 0 }).some(p => /round cap/.test(p)));
    });

    test("an assumption outside its range is refused rather than clamped", () => {
        assert.ok(problemsOf({ assumptions: { flanking: { striker: 1.5 } } }).some(p => /chance between 0 and 1/.test(p)));
        assert.ok(problemsOf({ assumptions: { rangeIncrement: { striker: 9 } } }).some(p => /increment is 1 to 6/.test(p)));
    });

    test("a declared assumption inside its range is fine", () => {
        assert.deepEqual(problemsOf({ assumptions: { flanking: { striker: 0.5 }, rangeIncrement: { striker: 2 } } }), []);
    });

    test("the problems come back as a list, not as the first one found", () => {
        const problems = scenarioProblems(normaliseScenario({ name: "", heroes: [], foes: [] }));
        assert.ok(problems.length > 2, "an author should be able to fix everything in one pass");
    });

    /*
        A line does not know which scenario it is in, so targetingProblem cannot catch this and the run
        cannot either: aiming at nobody resolves to nobody, and in the line table that is indistinguishable
        from a line that was illegal in all thousand runs.
    */
    test("a line aiming at a slot nobody filled is refused, and the slot is named", () => {
        const aimed = { lines: [{
            id: "focus", action: { name: "Rapier", type: "weapon" },
            targeting: { rule: "namedSlot", slotId: "foe-2" },
        }] };
        assert.ok(problemsOf({ heroes: [slot("striker", { plan: aimed })] })
            .some(p => /aims at "foe-2", which is nobody in this scenario/.test(p)));
    });

    test("a line aiming at a slot that is filled is left alone", () => {
        const aimed = { lines: [{
            id: "focus", action: { name: "Rapier", type: "weapon" },
            targeting: { rule: "namedSlot", slotId: "foe-1" },
        }] };
        assert.deepEqual(problemsOf({ heroes: [slot("striker", { plan: aimed })] }), []);
    });

    test("a plan longer than a plan is refused", () => {
        const lines = Array.from({ length: LIMITS.lines + 1 }, (_, i) => ({
            id: `l${i}`, action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP",
        }));
        assert.ok(problemsOf({ heroes: [slot("striker", { plan: { lines } })] })
            .some(p => /not a plan, it is a program/.test(p)));
    });
});

describe("the premises a result has to carry", () => {
    test("the seed, the runs, the cap and the assumptions, because two runs are comparable only when they match", () => {
        const p = premisesOf(scenario({ assumptions: { flanking: { striker: 0.5 } } }));
        assert.equal(p.seed, 7);
        assert.equal(p.runs, 1000);
        assert.equal(p.roundCap, 10);
        assert.equal(p.assumptions.flanking.striker, 0.5);
    });

    test("every pinned line and what it was pinned to", () => {
        const pinned = slot("striker", { plan: { lines: [
            { id: "open", action: { name: "Rapier", type: "weapon" }, targeting: "lowestHP", pin: "criticalSuccess" },
        ] } });
        assert.deepEqual(premisesOf(scenario({ heroes: [pinned] })).pins,
            [{ slotId: "striker", lineId: "open", pinnedTo: "criticalSuccess" }]);
    });

    test("what is not modelled, on the face of the readout rather than in a tooltip", () => {
        //A comparison that is quiet about a bias it knows about is worse than no comparison
        assert.ok(premisesOf(scenario()).notModelled.includes("reactions"));
    });
});
