import { beforeEach, describe, expect, test } from "vitest";
import { useBattleStore } from "./battleStore";
import { character, settings } from "./roundFixtures";

const store = () => useBattleStore.getState();
const hero = (overrides = {}) => character({ id: "h1", sourceID: "h1", name: "Valeros", side: "hero", ...overrides });
const foe = (overrides = {}) => character({ id: "f1", sourceID: "f1", ...overrides });
const slowed = { slug: "slowed", value: 1, duration: { type: "manual" } };
const stunned = value => ({ slug: "stunned", value, duration: { type: "manual" } });
const entry = c => ({ side: c.side, id: c.id, sourceID: c.sourceID, name: c.name, perception: 0, roll: null, total: 0 });

const board = (heroes, foes, overrides = {}) => useBattleStore.setState({
    parties: { heroes, foes }, round: 1, settings: settings(overrides), log: {}, error: "",
    initiative: { order: [], turnIndex: 0 },
    target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
    pendingAction: null, pendingNichePrompts: [], expiringConditions: [], persistCheckResults: [],
});
const inOrder = (...creatures) => store().setInitiativeOrder(creatures.map(entry));
const creature = id => [...store().parties.heroes, ...store().parties.foes].find(c => c.id === id);
const actionsOf = id => creature(id).actionsRemaining.filter(Boolean).length;
const give = (side, id, effect) => store().updateCharacterInList(side, id, c => ({ ...c, effects: [...c.effects, effect] }));
const pick = (side, id) => {
    useBattleStore.setState(s => ({ target: { ...s.target, mode: "activeActor" } }));
    store().selectTarget(side, id, id);
};

describe("with an initiative order", () => {
    beforeEach(() => {
        board([hero()], [foe()]);
        inOrder(hero(), foe());
    });

    test("a creature slowed before its turn loses the action when that turn comes up", () => {
        give("foe", "f1", slowed);
        store().nextTurn();
        expect(actionsOf("f1")).toBe(2);
    });

    test("the first creature of the next round loses its actions too", () => {
        store().nextTurn();
        give("hero", "h1", stunned(1));
        store().nextTurn();
        expect(store().round).toBe(2);
        expect(actionsOf("h1")).toBe(2);
        expect(creature("h1").effects).toEqual([]);
    });

    test("ending the round starts the next one at the top of the order", () => {
        store().nextTurn();
        give("hero", "h1", slowed);
        store().endRound();
        expect(store().initiative.turnIndex).toBe(0);
        expect(store().target.activeActor.id).toBe("h1");
        expect(actionsOf("h1")).toBe(2);
    });

    test("a condition ending on this turn is brought up when the order reaches it", () => {
        give("foe", "f1", { ...slowed, duration: { type: "endOfNextTurn", actorId: "h1", actorName: "Valeros", appliedRound: 1 } });
        store().nextTurn();
        expect(store().expiringConditions).toEqual([]);
        store().nextTurn();
        expect(store().expiringConditions).toMatchObject([{ charId: "f1", effectName: "slowed" }]);
    });

    test("a creature acting outside its turn does not use that turn up", () => {
        give("foe", "f1", stunned(1));
        pick("foe", "f1");
        expect(creature("f1").effects).toHaveLength(1);
        store().nextTurn();
        expect(actionsOf("f1")).toBe(2);
    });
});

describe("without an initiative order", () => {
    test("picking a creature to act begins its turn", () => {
        board([hero()], [foe({ effects: [stunned(1)] })]);
        pick("foe", "f1");
        expect(actionsOf("f1")).toBe(2);
        expect(creature("f1").effects).toEqual([]);
    });

    test("picking it again in the same round does not hand its actions back", () => {
        board([hero()], [foe()], { autoActions: false });
        pick("hero", "h1");
        store().spendActions({ side: "hero", id: "h1" }, 2);
        pick("foe", "f1");
        pick("hero", "h1");
        expect(actionsOf("h1")).toBe(1);
    });

    test("a creature left selected begins its next turn as the round ends", () => {
        board([hero()], [foe()]);
        pick("hero", "h1");
        give("hero", "h1", stunned(1));
        store().endRound();
        expect(actionsOf("h1")).toBe(2);
        expect(creature("h1").effects).toEqual([]);
    });
});
