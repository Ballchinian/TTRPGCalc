import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { useBattleStore } from "./battleStore";

const character = (overrides = {}) => ({
    id: "c1",
    sourceID: "src-1",
    name: "Goblin",
    side: "foe",
    level: 3,
    effects: [],
    offGuardSources: [],
    mapAttacks: 0,
    spentRiders: [],
    turnEndedRound: null,
    actionsRemaining: [true, true, true],
    stats: { currentHealth: 40, maxHealth: 40, tempHP: 0 },
    resistances: [],
    weaknesses: [],
    immunities: [],
    ...overrides,
});

const hero = (overrides = {}) => character({ id: "h1", name: "Valeros", side: "hero", ...overrides });
const foe = (overrides = {}) => character({ id: "f1", ...overrides });

const burning = (value = 5) => ({ slug: "persistent fire", value, damageType: "fire", duration: { type: "flatCheck", dc: 15 } });
const scared = (value = 3) => ({ slug: "frightened", value, duration: { type: "decrement" } });

const entryFor = c => ({ side: c.side, id: c.id, sourceID: c.sourceID, name: c.name, perception: 0, roll: null, total: 0 });

const battleOf = (heroes, foes, settingOverrides = {}) => {
    const order = [...heroes, ...foes].map(entryFor);
    useBattleStore.setState({
        parties: { heroes, foes },
        settings: {
            diceMode: "avg", autoActions: true, autoMAP: true,
            autoDecrementConditions: true, ignoreHP: false,
            ...settingOverrides,
        },
        round: 1,
        initiative: { order, turnIndex: 0 },
        target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
        log: {},
        persistCheckResults: [],
    });
};

const charById = id => {
    const { parties } = useBattleStore.getState();
    return [...parties.heroes, ...parties.foes].find(c => c.id === id);
};

const realRandom = Math.random;
const fixRoll = face => { Math.random = () => (face - 1) / 20 + 0.001; };
beforeEach(() => fixRoll(1));
afterEach(() => { Math.random = realRandom; });

describe("what ending a turn does to the creature leaving it", () => {
    test("its persistent damage lands", () => {
        battleOf([hero({ effects: [burning(5)] })], [foe()]);
        useBattleStore.getState().nextTurn();
        expect(charById("h1").stats.currentHealth).toBe(35);
    });

    test("its frightened steps down", () => {
        battleOf([hero({ effects: [scared(3)] })], [foe()]);
        useBattleStore.getState().nextTurn();
        expect(charById("h1").effects[0].value).toBe(2);
    });

    test("a passing recovery check clears the condition and is reported", () => {
        fixRoll(20);
        battleOf([hero({ effects: [burning(5)] })], [foe()]);
        useBattleStore.getState().nextTurn();
        expect(charById("h1").stats.currentHealth, "the damage still landed").toBe(35);
        expect(charById("h1").effects).toEqual([]);
        expect(useBattleStore.getState().persistCheckResults).toMatchObject([{ charName: "Valeros", recovered: true }]);
    });

    test("nobody else ticks with it", () => {
        battleOf(
            [hero({ effects: [burning(5)] })],
            [foe({ effects: [burning(5), scared(3)] })],
        );
        useBattleStore.getState().nextTurn();
        expect(charById("f1").stats.currentHealth, "the goblin has not had its turn yet").toBe(40);
        expect(charById("f1").effects.find(e => e.slug === "frightened").value).toBe(3);
    });
});

describe("the round end no longer ticks a creature twice", () => {
    test("a creature that took its turn is left alone by the round end", () => {
        battleOf([hero({ effects: [burning(5)] })], [foe()]);
        const { nextTurn } = useBattleStore.getState();
        nextTurn(); //hero's turn ends: 5 damage
        nextTurn(); //foe's turn ends, wrapping into the round end
        expect(charById("h1").stats.currentHealth, "one tick, not two").toBe(35);
        expect(useBattleStore.getState().round).toBe(2);
    });

    test("a creature the order skipped past is swept up by the round end", () => {
        battleOf([hero()], [foe({ effects: [burning(4)] })]);
        //Jumping straight to the last combatant leaves the foe's turn unended
        useBattleStore.setState(s => ({ initiative: { ...s.initiative, turnIndex: 1 } }));
        useBattleStore.getState().nextTurn();
        expect(charById("f1").stats.currentHealth).toBe(36);
    });

    test("a creature not in the order at all still ticks at the round end", () => {
        battleOf([hero()], []);
        //Added after initiative was rolled, so no entry names it
        useBattleStore.setState(s => ({ parties: { ...s.parties, foes: [foe({ effects: [scared(2)] })] } }));
        useBattleStore.getState().nextTurn();
        expect(charById("f1").effects[0].value).toBe(1);
    });

    test("both sets of recovery checks are reported when the round ends on a turn", () => {
        battleOf(
            [hero({ effects: [burning(5)] })],
            [foe({ effects: [burning(5)] })],
        );
        //Only the foe is up, so the hero never ends a turn and the round end catches them
        useBattleStore.setState(s => ({ initiative: { ...s.initiative, turnIndex: 1 } }));
        useBattleStore.getState().nextTurn();
        const names = useBattleStore.getState().persistCheckResults.map(r => r.charName);
        expect(names.sort()).toEqual(["Goblin", "Valeros"]);
    });
});

describe("ending the same turn more than once", () => {
    test("stepping back up the order and advancing again does not tick twice", () => {
        battleOf([hero({ effects: [burning(5)] })], [foe()]);
        const { nextTurn, setCurrentTurn } = useBattleStore.getState();
        nextTurn();
        setCurrentTurn(0);
        nextTurn();
        expect(charById("h1").stats.currentHealth).toBe(35);
    });

    test("the stamp is cleared by the round end, so the next round ticks again", () => {
        battleOf([hero({ effects: [burning(5)] })], [foe()]);
        const { nextTurn } = useBattleStore.getState();
        nextTurn();
        nextTurn(); //round 2 begins
        expect(charById("h1").turnEndedRound).toBe(null);
        nextTurn();
        expect(charById("h1").stats.currentHealth).toBe(30);
    });
});

describe("running out of actions", () => {
    test("the auto-advance ends the turn it is leaving", () => {
        //Only reached with action costs switched on, which is what autoActions off means
        battleOf(
            [hero({ effects: [burning(5)], actionsRemaining: [true, false, false] })],
            [foe()],
            { autoActions: false },
        );
        useBattleStore.getState().spendActions({ side: "hero", id: "h1" }, 1);
        expect(charById("h1").stats.currentHealth).toBe(35);
        expect(useBattleStore.getState().initiative.turnIndex, "and the foe is up").toBe(1);
    });

    test("pressing next turn afterwards does not tick it again", () => {
        battleOf(
            [hero({ effects: [burning(5)], actionsRemaining: [true, false, false] })],
            [foe()],
            { autoActions: false },
        );
        const { spendActions, setCurrentTurn, nextTurn } = useBattleStore.getState();
        spendActions({ side: "hero", id: "h1" }, 1);
        setCurrentTurn(0);
        nextTurn();
        expect(charById("h1").stats.currentHealth).toBe(35);
    });
});

describe("spending the last action while its outcome is still to be chosen", () => {
    const store = () => useBattleStore.getState();
    const turnIndex = () => store().initiative.turnIndex;
    const spendLast = () => {
        battleOf([hero({ actionsRemaining: [true, false, false] })], [foe()], { autoActions: false });
        useBattleStore.setState({ pendingAction: { mode: "choose" }, pendingNichePrompts: [] });
        store().spendActions({ side: "hero", id: "h1" }, 1);
    };

    test("the turn waits for the outcome, then moves on", () => {
        spendLast();
        expect(turnIndex()).toBe(0);
        store().clearPendingAction();
        expect(turnIndex()).toBe(1);
    });

    test("a save still to be answered holds it too", () => {
        spendLast();
        store().addNichePrompt({ id: "p1" });
        store().clearPendingAction();
        expect(turnIndex()).toBe(0);
        store().resolveNichePrompt();
        expect(turnIndex()).toBe(1);
    });

    test("settling an outcome with actions left does not move the turn", () => {
        battleOf([hero()], [foe()], { autoActions: false });
        useBattleStore.setState({ pendingAction: { mode: "choose" }, pendingNichePrompts: [] });
        store().clearPendingAction();
        expect(turnIndex()).toBe(0);
    });

    test("nor does it when actions are not being counted", () => {
        battleOf([hero({ actionsRemaining: [false, false, false] })], [foe()]);
        useBattleStore.setState({ pendingAction: { mode: "choose" }, pendingNichePrompts: [] });
        store().clearPendingAction();
        expect(turnIndex()).toBe(0);
    });
});

describe("hand tracking", () => {
    test("nothing ticks on a turn end when automatic tracking is off", () => {
        battleOf(
            [hero({ effects: [burning(5), scared(3)] })],
            [foe()],
            { autoDecrementConditions: false },
        );
        useBattleStore.getState().nextTurn();
        expect(charById("h1").stats.currentHealth).toBe(40);
        expect(charById("h1").effects.find(e => e.slug === "frightened").value).toBe(3);
    });
});
