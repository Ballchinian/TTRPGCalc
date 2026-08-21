import { describe, test, expect } from "vitest";
import { useBattleStore } from "./battleStore";

/*
    Create a Diversion's hidden is bought on the promise of doing nothing obvious, and PF2e ends it
    the moment the diverter does anything other than Step, Hide or Sneak. None of those three is an
    action this app resolves, so resolveTurn hands the store the ids the actor was holding before the
    action and they all go. The other end of the same condition, the end of the diverter's turn, is
    the currentTurn duration, cleared in endTurn.
*/

const hiddenBy = (instanceId, extra = {}) => ({
    slug: "hidden",
    value: 1,
    duration: { type: "currentTurn" },
    endsOnObviousAction: true,
    source: { instanceId, appliedByAction: "Create a Diversion" },
    ...extra,
});

const character = (effects = []) => ({
    id: "h1", sourceID: "s1", name: "Valeros", side: "hero",
    effects, offGuardSources: [], mapAttacks: 0, spentRiders: [], turnEndedRound: null,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    resistances: [], weaknesses: [], immunities: [],
});

const boardWith = (effects) => useBattleStore.setState({
    parties: { heroes: [character(effects)], foes: [] },
    settings: { diceMode: "avg", autoActions: true, autoMAP: true, autoDecrementConditions: true, ignoreHP: false, capOverkill: false },
    round: 1,
    initiative: { order: [], turnIndex: 0 },
    target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
});

const actor = () => useBattleStore.getState().parties.heroes[0];
const slugs = () => actor().effects.map(e => e.slug);
const ref = { side: "hero", id: "h1" };

describe("taking an obvious action", () => {
    test("drops the hidden the actor was holding", () => {
        boardWith([hiddenBy("hidden-1")]);
        useBattleStore.getState().takeObviousAction(ref, ["hidden-1"]);
        expect(slugs()).toEqual([]);
    });

    test("leaves conditions that carry no such promise", () => {
        boardWith([hiddenBy("hidden-1"), { slug: "frightened", value: 2, duration: { type: "decrement" }, source: { instanceId: "fright-1" } }]);
        useBattleStore.getState().takeObviousAction(ref, ["hidden-1"]);
        expect(slugs()).toEqual(["frightened"]);
    });

    test("spares a hidden the same action just applied", () => {
        //The ids are read before the action resolves, so a second diversion's hidden is not on the list
        boardWith([hiddenBy("hidden-2")]);
        useBattleStore.getState().takeObviousAction(ref, ["hidden-1"]);
        expect(slugs()).toEqual(["hidden"]);
    });

    test("an actor holding none of them is left alone", () => {
        boardWith([{ slug: "prone", value: 1, duration: { type: "manual" } }]);
        useBattleStore.getState().takeObviousAction(ref, []);
        expect(slugs()).toEqual(["prone"]);
    });

    test("takes the off-guard the dropped condition was feeding with it", () => {
        const board = character([hiddenBy("hidden-1"), { slug: "off-guard", value: 1, duration: { type: "manual" } }]);
        board.offGuardSources = ["hidden"];
        useBattleStore.setState({
            parties: { heroes: [board], foes: [] },
            settings: { diceMode: "avg", autoActions: true, autoMAP: true, autoDecrementConditions: true, ignoreHP: false, capOverkill: false },
            round: 1,
            initiative: { order: [], turnIndex: 0 },
            target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
        });
        useBattleStore.getState().takeObviousAction(ref, ["hidden-1"]);
        expect(slugs()).toEqual([]);
        expect(actor().offGuardSources).toEqual([]);
    });
});

describe("the turn it was bought for ending", () => {
    const twoInOrder = () => {
        useBattleStore.setState({
            parties: {
                heroes: [character([hiddenBy("hidden-1")])],
                foes: [{ ...character(), id: "f1", name: "Goblin", side: "foe" }],
            },
            settings: { diceMode: "avg", autoActions: true, autoMAP: true, autoDecrementConditions: true, ignoreHP: false, capOverkill: false },
            round: 1,
            initiative: {
                order: [
                    { side: "hero", id: "h1", sourceID: "s1", name: "Valeros", perception: 0, roll: null, total: 0 },
                    { side: "foe", id: "f1", sourceID: "s2", name: "Goblin", perception: 0, roll: null, total: 0 },
                ],
                turnIndex: 0,
            },
            target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
        });
    };

    test("a diversion nobody followed up still ends when the turn does", () => {
        twoInOrder();
        useBattleStore.getState().nextTurn();
        expect(slugs()).toEqual([]);
    });

    test("and it ends even with automatic tracking off, being the boundary rather than a tick", () => {
        twoInOrder();
        useBattleStore.setState(s => ({ settings: { ...s.settings, autoDecrementConditions: false } }));
        useBattleStore.getState().nextTurn();
        expect(slugs()).toEqual([]);
    });
});
