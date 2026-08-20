import { describe, test, expect } from "vitest";
import { useBattleStore } from "./battleStore";

/*
    Turn order decides who acts before whom, which is the difference between a debuff landing in
    time and landing a round late. Ties are the only interesting part: PF2e breaks them by side,
    with a foe tied against a PC going first.
*/

const char = (id, side, perception) => ({
    id, sourceID: `src-${id}`, name: id, side,
    stats: { perception, currentHealth: 10, maxHealth: 10 },
});

const rollWith = (heroes, foes, mode = "avg") => {
    useBattleStore.setState({
        parties: { heroes, foes },
        initiative: { order: [], turnIndex: 0 },
        target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
    });
    useBattleStore.getState().rollInitiative(mode);
    return useBattleStore.getState().initiative.order.map(e => e.id);
};

describe("rolling initiative", () => {
    test("orders everyone by their total, highest first", () => {
        expect(rollWith([char("h1", "hero", 9), char("h2", "hero", 3)], [char("f1", "foe", 6)]))
            .toEqual(["h1", "f1", "h2"]);
    });

    test("a foe tied with a PC goes first", () => {
        expect(rollWith([char("h1", "hero", 5)], [char("f1", "foe", 5)])).toEqual(["f1", "h1"]);
    });

    test("the side rule applies to each tie separately, not to the whole order", () => {
        //h1 outrolls both, then the foe takes the tie at 5, and the slowest hero brings up the rear
        const order = rollWith(
            [char("h1", "hero", 9), char("h2", "hero", 5), char("h3", "hero", 1)],
            [char("f1", "foe", 5)],
        );
        expect(order).toEqual(["h1", "f1", "h2", "h3"]);
    });

    test("creatures on the same side keep their party order, for the players to rearrange", () => {
        const heroes = [char("h1", "hero", 4), char("h2", "hero", 4), char("h3", "hero", 4)];
        expect(rollWith(heroes, [])).toEqual(["h1", "h2", "h3"]);
    });

    test("the first in the order becomes the active actor", () => {
        rollWith([char("h1", "hero", 2)], [char("f1", "foe", 8)]);
        expect(useBattleStore.getState().target.activeActor.id).toBe("f1");
    });
});
