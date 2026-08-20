import { describe, test, expect, beforeEach } from "vitest";
import { useBattleStore } from "./battleStore";

/*
    Picking targets used to cost three clicks a time: enter the mode, click the card, leave it. A
    click with no mode set now lands on the target list whenever the selected action takes targets,
    so the mode buttons are the exception rather than the path. Choosing the active actor is
    deliberately left out of that: it resets the previous actor's MAP, which a stray click must not do.
*/

const hero = { side: "hero", id: "h1", sourceID: "s1", name: "Hero", stats: {}, effects: [] };
const foe = { side: "foe", id: "f1", sourceID: "s2", name: "Foe", stats: {}, effects: [] };

const setup = (action, targetState = {}) => useBattleStore.setState({
    parties: { heroes: [hero], foes: [foe] },
    action: { selected: "Strike", selectedType: "weapon", choosing: false, ...action },
    target: { mode: null, activeActor: null, selectedTargetCharacters: [], ...targetState },
});

const targetIds = () => useBattleStore.getState().target.selectedTargetCharacters.map(c => c.id);

beforeEach(() => setup({ targetType: "single" }));

describe("selectTarget with no mode entered", () => {
    test("targets the clicked card when the action takes a single target", () => {
        useBattleStore.getState().selectTarget("foe", "f1", "s2");

        expect(targetIds()).toEqual(["f1"]);
        expect(useBattleStore.getState().target.mode).toBe(null);
    });

    test("adds to the selection for an aoe rather than replacing", () => {
        setup({ targetType: "aoe" });

        useBattleStore.getState().selectTarget("foe", "f1", "s2");
        useBattleStore.getState().selectTarget("hero", "h1", "s1");

        expect(targetIds()).toEqual(["f1", "h1"]);
    });

    test("clicking a chosen target again drops it", () => {
        useBattleStore.getState().selectTarget("foe", "f1", "s2");
        useBattleStore.getState().selectTarget("foe", "f1", "s2");

        expect(targetIds()).toEqual([]);
    });

    test("does nothing when the action takes no targets", () => {
        setup({ targetType: "self" });

        useBattleStore.getState().selectTarget("foe", "f1", "s2");

        expect(targetIds()).toEqual([]);
    });

    test("does nothing when no action is selected", () => {
        setup({ selected: "", targetType: "" });

        useBattleStore.getState().selectTarget("foe", "f1", "s2");

        expect(targetIds()).toEqual([]);
    });

    test("never moves the active actor", () => {
        useBattleStore.getState().selectTarget("hero", "h1", "s1");

        expect(useBattleStore.getState().target.activeActor).toBe(null);
    });
});

describe("selectTarget with a mode entered", () => {
    test("activeActor mode still wins over the action's target type", () => {
        setup({ targetType: "single" }, { mode: "activeActor" });

        useBattleStore.getState().selectTarget("hero", "h1", "s1");

        expect(useBattleStore.getState().target.activeActor.id).toBe("h1");
        expect(targetIds()).toEqual([]);
    });

    test("single target leaves the mode once one is picked", () => {
        setup({ targetType: "single" }, { mode: "targetCharacters" });

        useBattleStore.getState().selectTarget("foe", "f1", "s2");

        expect(useBattleStore.getState().target.mode).toBe(null);
    });
});
