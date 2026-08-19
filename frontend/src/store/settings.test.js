import { describe, test, expect, beforeEach } from "vitest";
import { useBattleStore, RECAP_TOGGLE_DEFAULTS } from "./battleStore";

/*
    Recap toggles are settings, not component state, so a reading survives leaving the page. A
    persisted battle from before they moved has no recapToggles at all, and persist replaces the
    whole settings object rather than merging it, so every write has to fill the gap.
*/

const setSettings = (settings) => useBattleStore.setState({ settings });

beforeEach(() => setSettings({ diceMode: "avg", showDamageModifiers: true, recapToggles: { ...RECAP_TOGGLE_DEFAULTS } }));

describe("setRecapToggle", () => {
    test("flips one toggle and leaves the rest alone", () => {
        useBattleStore.getState().setRecapToggle("offGuard", true);

        const { recapToggles } = useBattleStore.getState().settings;
        expect(recapToggles.offGuard).toBe(true);
        expect(recapToggles.buffs).toBe(RECAP_TOGGLE_DEFAULTS.buffs);
    });

    test("fills in the defaults when the stored settings predate the toggles", () => {
        setSettings({ diceMode: "avg", showDamageModifiers: true });

        useBattleStore.getState().setRecapToggle("luck", true);

        const { recapToggles } = useBattleStore.getState().settings;
        expect(recapToggles.luck).toBe(true);
        expect(Object.keys(recapToggles).sort()).toEqual(Object.keys(RECAP_TOGGLE_DEFAULTS).sort());
    });

    test("keeps the other settings", () => {
        useBattleStore.getState().setRecapToggle("map", true);

        expect(useBattleStore.getState().settings.diceMode).toBe("avg");
        expect(useBattleStore.getState().settings.showDamageModifiers).toBe(true);
    });
});
