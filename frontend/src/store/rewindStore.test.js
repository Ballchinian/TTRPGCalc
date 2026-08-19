import { describe, test, expect, beforeEach } from "vitest";
import { useRewindStore, MAX_REWIND_STEPS } from "./rewindStore";
import { useBattleStore } from "./battleStore";
import { useRecapStore } from "./recapStore";

/*
    Rewinding has to put back the battle and the recap together. Restoring only one of them leaves a
    fight whose recap claims damage nobody took, which is worse than no undo at all.
*/

const goblin = (currentHealth, effects = []) => ({
    id: "t1", name: "Goblin", side: "foe", effects,
    stats: { currentHealth, maxHealth: 40 },
});

const setBattle = (currentHealth, round, effects) => {
    useBattleStore.setState({ parties: { heroes: [], foes: [goblin(currentHealth, effects)] }, round });
};

const health = () => useBattleStore.getState().parties.foes[0].stats.currentHealth;

beforeEach(() => {
    useRewindStore.getState().clearRewind();
    useRecapStore.getState().clearRecap();
    useBattleStore.setState({ parties: { heroes: [], foes: [] }, round: 1, initiative: { order: [], turnIndex: 0 }, log: {} });
});

describe("capture and step back", () => {
    test("puts the battle and the recap back to just before the step", () => {
        setBattle(40, 1);
        useRewindStore.getState().capture("Ezren: Fireball");
        setBattle(18, 1);
        useRecapStore.getState().addEntry(1, { actorName: "Ezren", actionName: "Fireball", targets: [], totalDamage: 22 });

        useRewindStore.getState().stepBack();

        expect(health()).toBe(40);
        expect(useRecapStore.getState().recapHistory[1]).toBeUndefined();
        expect(useRewindStore.getState().steps).toEqual([]);
    });

    test("restores the round a round end moved past", () => {
        setBattle(40, 2, [{ slug: "frightened", value: 2 }]);
        useRewindStore.getState().capture("End of round 2");
        setBattle(40, 3, [{ slug: "frightened", value: 1 }]);

        useRewindStore.getState().stepBack();

        expect(useBattleStore.getState().round).toBe(2);
        expect(useBattleStore.getState().parties.foes[0].effects[0].value).toBe(2);
    });

    test("does nothing when there is nothing to step back to", () => {
        setBattle(30, 1);
        useRewindStore.getState().stepBack();
        expect(health()).toBe(30);
    });

    test("clears a pending action rather than restoring one mid-flight", () => {
        setBattle(40, 1);
        useRewindStore.getState().capture("Ezren: Fireball");
        useBattleStore.setState({ pendingAction: { mode: "choose" }, error: "something" });

        useRewindStore.getState().stepBack();

        expect(useBattleStore.getState().pendingAction).toBeNull();
        expect(useBattleStore.getState().error).toBe("");
    });
});

describe("rewinding several steps at once", () => {
    test("drops the step it went back to and everything after it", () => {
        setBattle(40, 1);
        useRewindStore.getState().capture("first");
        setBattle(30, 1);
        useRewindStore.getState().capture("second");
        setBattle(20, 1);
        useRewindStore.getState().capture("third");
        setBattle(10, 1);

        const [first] = useRewindStore.getState().steps;
        useRewindStore.getState().rewindTo(first.id);

        expect(health()).toBe(40);
        expect(useRewindStore.getState().steps).toEqual([]);
    });

    test("ignores a step that is no longer in the list", () => {
        setBattle(40, 1);
        useRewindStore.getState().capture("first");
        setBattle(30, 1);

        useRewindStore.getState().rewindTo(-1);

        expect(health()).toBe(30);
        expect(useRewindStore.getState().steps).toHaveLength(1);
    });
});

describe("the step cap", () => {
    test("keeps the newest steps and forgets the oldest", () => {
        for (let i = 0; i <= MAX_REWIND_STEPS; i++) {
            setBattle(i, 1);
            useRewindStore.getState().capture(`step ${i}`);
        }

        const { steps } = useRewindStore.getState();
        expect(steps).toHaveLength(MAX_REWIND_STEPS);
        expect(steps[0].label).toBe("step 1");
    });
});
