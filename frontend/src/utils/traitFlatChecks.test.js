import { describe, test, expect } from "vitest";
import { getGatingFlatChecks, getTargetFlatChecks, flatCheckDC } from "./traitFlatChecks";

/*
    A condition that can cost an action before the action is even rolled. Getting the match wrong in
    either direction is expensive: a missed check hands the caster a spell they should have lost, and
    a spurious one taxes an action nothing was gating.
*/

const effectDefs = [
    { name: "grabbed", traitFlatCheck: { trait: "manipulate", dc: 5 } },
    { name: "stupefied", traitFlatCheck: { trait: "spell", dc: 5, perValue: 1 } },
    { name: "dazzled", traitFlatCheck: { trait: "attack", dc: 5 } },
    { name: "blinded", traitFlatCheck: { trait: "attack", dc: 11 } },
    { name: "frightened", traitFlatCheck: null },
];

const actor = (...effects) => ({ effects });
const cond = (slug, value = 1) => ({ slug, value });

test("flatCheckDC: a fixed DC ignores the level, a scaling one adds it", () => {
    expect(flatCheckDC({ trait: "manipulate", dc: 5 }, 4)).toBe(5);
    expect(flatCheckDC({ trait: "spell", dc: 5, perValue: 1 }, 3)).toBe(8);
});

describe("which actions a condition gates", () => {
    test("casting counts as manipulate, so grabbed gates a spell", () => {
        const checks = getGatingFlatChecks(actor(cond("grabbed")), "spell", [], effectDefs);
        expect(checks).toEqual([{ source: "grabbed", dc: 5, trait: "manipulate" }]);
    });

    test("stupefied gates a spell at 5 plus its value", () => {
        const checks = getGatingFlatChecks(actor(cond("stupefied", 2)), "spell", [], effectDefs);
        expect(checks).toEqual([{ source: "stupefied", dc: 7, trait: "spell" }]);
    });

    test("stupefied leaves a swing of a sword alone", () => {
        expect(getGatingFlatChecks(actor(cond("stupefied", 2)), "weapon", [], effectDefs)).toEqual([]);
    });

    test("a weapon carries the attack trait without storing it, so dazzled still gates it", () => {
        //The attack trait is required on every weapon, so it is never worth writing down
        const checks = getGatingFlatChecks(actor(cond("dazzled")), "weapon", [], effectDefs);
        expect(checks).toEqual([{ source: "dazzled", dc: 5, trait: "attack" }]);
    });

    test("a spell attack is gated by dazzled when the spell carries the attack trait", () => {
        const checks = getGatingFlatChecks(actor(cond("dazzled")), "spell", ["attack"], effectDefs);
        expect(checks).toEqual([{ source: "dazzled", dc: 5, trait: "attack" }]);
    });

    test("a condition with no flat check of its own gates nothing", () => {
        expect(getGatingFlatChecks(actor(cond("frightened", 3)), "weapon", [], effectDefs)).toEqual([]);
    });

    test("a creature with no conditions is never gated", () => {
        expect(getGatingFlatChecks({ effects: [] }, "spell", [], effectDefs)).toEqual([]);
        expect(getGatingFlatChecks(null, "spell", [], effectDefs)).toEqual([]);
    });

    test("several conditions each report their own check", () => {
        const checks = getGatingFlatChecks(actor(cond("grabbed"), cond("stupefied", 3)), "spell", [], effectDefs);
        expect(checks).toEqual([
            { source: "grabbed", dc: 5, trait: "manipulate" },
            { source: "stupefied", dc: 8, trait: "spell" },
        ]);
    });
});

describe("flat checks the targets force back", () => {
    const targetDefs = [
        { name: "concealed", targetFlatCheck: { dc: 5 } },
        { name: "hidden", targetFlatCheck: { dc: 11 } },
        { name: "undetected", targetFlatCheck: { dc: 11 } },
        { name: "prone", targetFlatCheck: null },
    ];
    const target = (id, ...effects) => ({ id, side: "foe", name: `T${id}`, effects });

    test("a concealed target asks for a DC 5 check", () => {
        expect(getTargetFlatChecks([target(1, cond("concealed"))], targetDefs)).toEqual([
            { id: 1, side: "foe", name: "T1", source: "concealed", dc: 5 },
        ]);
    });

    test("only the hardest check is rolled when a target is both concealed and hidden", () => {
        const checks = getTargetFlatChecks([target(1, cond("concealed"), cond("hidden"))], targetDefs);
        expect(checks).toEqual([{ id: 1, side: "foe", name: "T1", source: "hidden", dc: 11 }]);
    });

    test("targets with nothing to hide behind are left out entirely", () => {
        const checks = getTargetFlatChecks([target(1, cond("prone")), target(2, cond("undetected"))], targetDefs);
        expect(checks.map(c => c.id)).toEqual([2]);
    });

    test("a target hidden only from someone else asks nothing of this attacker", () => {
        const hiddenFromBob = { id: 1, side: "foe", name: "T1", effects: [{ slug: "hidden", value: 1, against: ["bob"] }] };
        expect(getTargetFlatChecks([hiddenFromBob], targetDefs, "bob")).toEqual([
            { id: 1, side: "foe", name: "T1", source: "hidden", dc: 11 },
        ]);
        expect(getTargetFlatChecks([hiddenFromBob], targetDefs, "alice")).toEqual([]);
    });

    test("naming nobody hides the target from everyone", () => {
        //Which is what ticking hidden on its own has always meant, so no attacker id still rolls
        const checks = getTargetFlatChecks([target(1, cond("hidden"))], targetDefs, "alice");
        expect(checks).toEqual([{ id: 1, side: "foe", name: "T1", source: "hidden", dc: 11 }]);
    });

    test("no visibility conditions defined means no checks at all", () => {
        expect(getTargetFlatChecks([target(1, cond("concealed"))], [])).toEqual([]);
        expect(getTargetFlatChecks(undefined, targetDefs)).toEqual([]);
    });
});
