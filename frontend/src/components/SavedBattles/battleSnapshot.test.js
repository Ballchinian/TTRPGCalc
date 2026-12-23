import { describe, test, expect, beforeEach } from "vitest";
import { useBattleStore } from "../../store/battleStore";
import { useRecapStore } from "../../store/recapStore";
import { markBattleSaved, hasUnsavedChanges } from "./battleSnapshot";

describe("hasUnsavedChanges", () => {
    const hero = (overrides = {}) => ({ id: "h1", sourceID: "src-1", name: "Ezren", side: "hero", effects: [], stats: { currentHealth: 30, maxHealth: 30 }, ...overrides });

    beforeEach(() => {
        useBattleStore.setState({
            parties: { heroes: [hero()], foes: [] },
            round: 1,
            initiative: { order: [], turnIndex: 0 },
            target: { mode: null, activeActor: null, selectedTargetCharacters: [] },
            action: { selected: "", selectedType: "", targetType: "", choosing: false },
            lastSavedSignature: null,
        });
        useRecapStore.setState({ recapHistory: {} });
    });

    test("treats an empty battle as nothing to lose, however far it has drifted", () => {
        useBattleStore.setState({ parties: { heroes: [], foes: [] } });
        expect(hasUnsavedChanges()).toBe(false);
    });

    test("treats a battle that has never been saved as unsaved work", () => {
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("goes quiet once the battle is stamped as saved", () => {
        markBattleSaved();
        expect(hasUnsavedChanges()).toBe(false);
    });

    test("notices damage taken since the save", () => {
        markBattleSaved();
        useBattleStore.setState({ parties: { heroes: [hero({ stats: { currentHealth: 12, maxHealth: 30 } })], foes: [] } });
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("notices a new recap entry since the save", () => {
        markBattleSaved();
        useRecapStore.setState({ recapHistory: { 1: [{ actorId: "h1", totalDamage: 8 }] } });
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("notices the round moving on", () => {
        markBattleSaved();
        useBattleStore.setState({ round: 2 });
        expect(hasUnsavedChanges()).toBe(true);
    });

    test("ignores which action and target happen to be selected", () => {
        //Selection is where the user is looking, not work: warning about it would train the warning out
        markBattleSaved();
        useBattleStore.setState({
            action: { selected: "Fireball", selectedType: "spell", targetType: "single", choosing: true },
            target: { mode: "select", activeActor: { id: "h1" }, selectedTargetCharacters: [{ id: "f1" }] },
        });
        expect(hasUnsavedChanges()).toBe(false);
    });
});
