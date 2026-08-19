import { describe, test, expect, beforeEach } from "vitest";
import { useRecapStore } from "./recapStore";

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
