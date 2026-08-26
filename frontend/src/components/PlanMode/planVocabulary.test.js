import { describe, test, expect } from "vitest";
import {
    TESTS, RUN_TESTS,
} from "../../../../backend/modules/encounter/plan/clauses.js";
import { TARGETING_RULES as ENGINE_RULES } from "../../../../backend/modules/encounter/plan/targeting.js";
import {
    CLAUSE_FIELDS, CREATURE_TEST_IDS, RUN_TEST_IDS, TARGETING_RULES,
    labelForTest, labelForTargeting, testsFor,
} from "./planVocabulary";

/*
    The editor's controls against the engine's language.

    This is the same argument as the parity tests that used to guard the two classFeatures copies,
    pointed at the authoring surface instead. A dropdown offering a clause the engine does not have
    produces a line that never fires, and a dropdown missing one it does have makes a rule
    unauthorable: both are silent, and both look like the plan being wrong rather than the editor.

    So the lists themselves are imported rather than retyped, and what is checked here is the half that
    cannot be: that every test the engine gained has somewhere to be filled in and something to be
    called. Adding a clause to the language fails this until the editor can author it.
*/

const ENGINE_TESTS = [...Object.keys(TESTS), ...Object.keys(RUN_TESTS)];

describe("every clause the engine has, the editor can author", () => {
    test("each test says what it needs filled in beside it", () => {
        const missing = ENGINE_TESTS.filter(id => CLAUSE_FIELDS[id] === undefined);
        expect(missing).toEqual([]);
    });

    test("each test reads as something other than its own id", () => {
        const unlabelled = ENGINE_TESTS.filter(id => labelForTest(id) === id);
        expect(unlabelled).toEqual([]);
    });

    test("the fields a test asks for are ones the builder knows how to render", () => {
        for (const [id, fields] of Object.entries(CLAUSE_FIELDS)) {
            if (fields.arg) expect(["condition", "pool"]).toContain(fields.arg);
            if (fields.value) expect(["count", "fraction"]).toContain(fields.value);
            expect(fields.arg || fields.value).toBeTruthy();
            expect(ENGINE_TESTS).toContain(id);
        }
    });

    //A clause the engine cannot evaluate is a line held back on a rule nobody checked
    test("the editor offers nothing the engine does not have", () => {
        expect([...CREATURE_TEST_IDS, ...RUN_TEST_IDS].filter(id => !ENGINE_TESTS.includes(id))).toEqual([]);
    });
});

describe("the subject decides which tests are on offer", () => {
    test("the fight is asked about rounds and bodies standing, not about conditions", () => {
        expect(testsFor("run")).toEqual(RUN_TEST_IDS);
        expect(testsFor("run")).not.toContain("hasCondition");
    });

    test("a creature is asked about itself, not about the round", () => {
        expect(testsFor("self")).toEqual(CREATURE_TEST_IDS);
        expect(testsFor("target")).toEqual(CREATURE_TEST_IDS);
        expect(testsFor("self")).not.toContain("roundIs");
    });
});

describe("every targeting rule the engine has, the editor can pick", () => {
    test("the list is the engine's own", () => {
        expect(TARGETING_RULES).toEqual(ENGINE_RULES);
    });

    test("each rule reads as something other than its own id", () => {
        const unlabelled = ENGINE_RULES.filter(rule => labelForTargeting(rule) === rule);
        expect(unlabelled).toEqual([]);
    });
});
