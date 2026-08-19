import { describe, test, expect, beforeEach } from "vitest";
import { useRecapStore, MAX_RECAP_ROUNDS, describeDroppedRounds } from "./recapStore";

/*
    The recap is the record everything else in the app reads from, so an entry landing on the wrong
    action is a wrong attribution the user has no way to spot. Crit spec results arrive after their
    action resolves and used to attach to whatever sat last in the round.
*/

const entry = (actionId, actorName) => ({ actionId, actorName, actionName: "Strike", targets: [], totalDamage: 0 });

beforeEach(() => useRecapStore.getState().clearRecap());

describe("appendCritSpec", () => {
    test("attaches to the entry with the matching action id, not the last one", () => {
        const { addEntry, appendCritSpec } = useRecapStore.getState();
        addEntry(1, entry("a-1", "Valeros"));
        addEntry(1, entry("a-2", "Ezren"));

        appendCritSpec(1, "a-1", { text: "Sword crit spec", kind: "applied" });

        const [first, second] = useRecapStore.getState().recapHistory[1];
        expect(first.critSpecImpacts).toHaveLength(1);
        expect(second.critSpecImpacts).toBeUndefined();
    });

    test("falls back to the last entry when the recap predates action ids", () => {
        const { addEntry, appendCritSpec } = useRecapStore.getState();
        addEntry(1, { actorName: "Valeros", actionName: "Strike", targets: [], totalDamage: 0 });

        appendCritSpec(1, null, { text: "Sword crit spec", kind: "applied" });

        expect(useRecapStore.getState().recapHistory[1][0].critSpecImpacts).toHaveLength(1);
    });

    test("falls back to the last entry when the id is not in the round", () => {
        const { addEntry, appendCritSpec } = useRecapStore.getState();
        addEntry(1, entry("a-1", "Valeros"));

        appendCritSpec(1, "gone", { text: "Sword crit spec", kind: "applied" });

        expect(useRecapStore.getState().recapHistory[1][0].critSpecImpacts).toHaveLength(1);
    });

    test("does nothing when the round holds no entries", () => {
        useRecapStore.getState().appendCritSpec(4, "a-1", { text: "x", kind: "none" });
        expect(useRecapStore.getState().recapHistory[4]).toBeUndefined();
    });
});

describe("the round cap", () => {
    test("keeps the newest rounds and records what fell off", () => {
        const { addEntry } = useRecapStore.getState();
        for (let r = 1; r <= MAX_RECAP_ROUNDS + 3; r++) addEntry(r, entry(`a-${r}`, "Valeros"));

        const { recapHistory, droppedRounds } = useRecapStore.getState();
        expect(Object.keys(recapHistory)).toHaveLength(MAX_RECAP_ROUNDS);
        expect(recapHistory[1]).toBeUndefined();
        expect(recapHistory[MAX_RECAP_ROUNDS + 3]).toBeDefined();
        expect(droppedRounds).toEqual([1, 2, 3]);
    });

    test("drops nothing while the fight is within the cap", () => {
        const { addEntry } = useRecapStore.getState();
        for (let r = 1; r <= MAX_RECAP_ROUNDS; r++) addEntry(r, entry(`a-${r}`, "Valeros"));

        expect(useRecapStore.getState().droppedRounds).toEqual([]);
    });

    test("clearing forgets the dropped rounds too", () => {
        const { addEntry } = useRecapStore.getState();
        for (let r = 1; r <= MAX_RECAP_ROUNDS + 1; r++) addEntry(r, entry(`a-${r}`, "Valeros"));
        useRecapStore.getState().clearRecap();

        expect(useRecapStore.getState().droppedRounds).toEqual([]);
    });
});

describe("describeDroppedRounds", () => {
    test("says nothing when nothing was dropped", () => {
        expect(describeDroppedRounds([])).toBeNull();
    });

    test("reads a run as a range", () => {
        expect(describeDroppedRounds([1, 2, 3])).toBe("Rounds 1-3 are");
    });

    test("lists rounds that are not a run", () => {
        expect(describeDroppedRounds([1, 2, 5])).toBe("Rounds 1, 2 and 5 are");
    });

    test("keeps a single round singular", () => {
        expect(describeDroppedRounds([4])).toBe("Round 4 is");
    });
});
