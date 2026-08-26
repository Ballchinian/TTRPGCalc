import { describe, test, expect, beforeEach } from "vitest";
import { usePlanModeStore, emptyScenario, LIMITS, slotsOf } from "./planModeStore";

/*
    The scenario being authored.

    Two things are worth pinning here and neither is about React. Order is the whole authoring
    language, because the list is read top to bottom and the first line that can fire does, so moving a
    row is the edit that changes what a plan means most. And ids have to stay unique, because a slot id
    is what a comparison holds still and a line id is what the readout prints back at the author: two
    lines called "rapier" report as one row that is the sum of both.
*/

const store = () => usePlanModeStore.getState();
const heroes = () => store().scenario.heroes;
const linesOf = (slotId) => store().slotById(slotId)?.plan.lines ?? [];

const addSlotWith = (side, characterId) => {
    store().addSlot(side);
    const slot = slotsOf(store().scenario).at(-1);
    store().updateSlot(slot.id, { characterId });
    return slot.id;
};

const rapier = { name: "Rapier", type: "weapon" };

beforeEach(() => {
    usePlanModeStore.setState({ scenario: emptyScenario(), scenarioId: null, savedName: null });
});

describe("the slots, which are what a comparison holds still", () => {
    test("a slot goes on the side it was asked for, with an id of its own", () => {
        const hero = addSlotWith("hero", "c1");
        const foe = addSlotWith("foe", "c2");

        expect(heroes().map(s => s.id)).toEqual([hero]);
        expect(store().scenario.foes.map(s => s.id)).toEqual([foe]);
        expect(hero).not.toBe(foe);
    });

    test("two slots on the same side never share an id", () => {
        addSlotWith("hero", "c1");
        addSlotWith("hero", "c1");
        addSlotWith("hero", "c1");
        const ids = heroes().map(s => s.id);
        expect(new Set(ids).size).toBe(3);
    });

    test("a scenario stops at the cap rather than growing past what the server takes", () => {
        for (let i = 0; i < LIMITS.combatants + 3; i++) store().addSlot("foe");
        expect(slotsOf(store().scenario).length).toBe(LIMITS.combatants);
    });

    /*
        A chance left behind under an id nobody occupies is printed in the premises of every later run
        as a declared assumption about a creature that is not in the fight.
    */
    test("removing a slot takes its assumptions with it", () => {
        const hero = addSlotWith("hero", "c1");
        const other = addSlotWith("hero", "c2");
        store().setAssumption(hero, "flanking", 0.5);
        store().setAssumption(other, "flanking", 1);

        store().removeSlot(hero);

        expect(store().scenario.assumptions.flanking).toEqual({ [other]: 1 });
    });

    test("removing a slot takes it out of a fixed initiative order too", () => {
        const hero = addSlotWith("hero", "c1");
        const foe = addSlotWith("foe", "c2");
        store().setField("initiative", { mode: "fixed", order: [hero, foe] });

        store().removeSlot(hero);

        expect(store().scenario.initiative.order).toEqual([foe]);
    });

    test("an assumption cleared is removed rather than stored as zero, which is a declaration", () => {
        const hero = addSlotWith("hero", "c1");
        store().setAssumption(hero, "flanking", 0.5);
        store().setAssumption(hero, "flanking", null);

        expect(store().scenario.assumptions.flanking[hero]).toBeUndefined();
    });
});

describe("the lines, which are the plan", () => {
    let hero;
    beforeEach(() => { hero = addSlotWith("hero", "c1"); });

    test("a line is added partial, so the server decides what an unanswered question comes to", () => {
        store().addLine(hero, rapier);
        const [line] = linesOf(hero);

        expect(line.action).toEqual(rapier);
        expect(line.once).toBeNull();
        expect(line.pin).toBeNull();
        //Not "lowestHP": the editor does not choose a default and then have it mean something
        expect(line.targeting).toBeNull();
    });

    test("two lines for the same action get different ids", () => {
        store().addLine(hero, rapier);
        store().addLine(hero, rapier);
        const ids = linesOf(hero).map(l => l.id);

        expect(ids).toEqual(["rapier", "rapier-2"]);
    });

    test("a line is edited in place and its neighbours are left alone", () => {
        store().addLine(hero, rapier);
        store().addLine(hero, { name: "Demoralize", type: "global_action" });
        store().updateLine(hero, "rapier", { once: "perTurn" });

        expect(linesOf(hero)[0].once).toBe("perTurn");
        expect(linesOf(hero)[1].once).toBeNull();
    });

    test("a plan stops at the cap, because past it a list is a program", () => {
        for (let i = 0; i < LIMITS.lines + 3; i++) store().addLine(hero, rapier);
        expect(linesOf(hero).length).toBe(LIMITS.lines);
    });

    test("removing a line leaves the rest in their order", () => {
        ["a", "b", "c"].forEach(name => store().addLine(hero, { name, type: "global_action" }));
        store().removeLine(hero, "b");
        expect(linesOf(hero).map(l => l.id)).toEqual(["a", "c"]);
    });
});

describe("the order, which is the edit that changes most", () => {
    let hero;
    beforeEach(() => {
        hero = addSlotWith("hero", "c1");
        ["a", "b", "c"].forEach(name => store().addLine(hero, { name, type: "global_action" }));
    });

    test("a line moved up takes the place of the one above it", () => {
        store().moveLine(hero, 2, 0);
        expect(linesOf(hero).map(l => l.id)).toEqual(["c", "a", "b"]);
    });

    test("a line moved down does the same the other way", () => {
        store().moveLine(hero, 0, 2);
        expect(linesOf(hero).map(l => l.id)).toEqual(["b", "c", "a"]);
    });

    test("a move off either end changes nothing rather than dropping a line", () => {
        store().moveLine(hero, 0, -1);
        store().moveLine(hero, 2, 9);
        store().moveLine(hero, 1, 1);
        expect(linesOf(hero).map(l => l.id)).toEqual(["a", "b", "c"]);
    });

    test("one slot's order is not another's", () => {
        const foe = addSlotWith("foe", "c2");
        ["x", "y"].forEach(name => store().addLine(foe, { name, type: "global_action" }));
        store().moveLine(foe, 1, 0);

        expect(linesOf(foe).map(l => l.id)).toEqual(["y", "x"]);
        expect(linesOf(hero).map(l => l.id)).toEqual(["a", "b", "c"]);
    });
});

describe("adopting a plan and a scenario", () => {
    test("a drafted list replaces the slot's plan whole, because half-adopting one is worse", () => {
        const hero = addSlotWith("hero", "c1");
        store().addLine(hero, rapier);
        store().setPlan(hero, { lines: [{ id: "shout", action: { name: "Demoralize", type: "global_action" } }] });

        expect(linesOf(hero).map(l => l.id)).toEqual(["shout"]);
    });

    test("a scenario off the server remembers where it came from, so saving updates rather than copies", () => {
        store().adopt({ ...emptyScenario(), name: "Swash against a moderate 4" }, { id: "s1", name: "Swash against a moderate 4" });

        expect(store().scenarioId).toBe("s1");
        expect(store().scenario.name).toBe("Swash against a moderate 4");
    });

    test("starting again forgets the scenario it was editing as well as its contents", () => {
        store().adopt({ ...emptyScenario(), name: "x" }, { id: "s1", name: "x" });
        store().reset();

        expect(store().scenarioId).toBeNull();
        expect(slotsOf(store().scenario)).toEqual([]);
    });
});
