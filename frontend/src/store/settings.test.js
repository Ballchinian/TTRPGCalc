import { describe, test, expect, beforeEach } from "vitest";
import { useBattleStore } from "./battleStore";
import { RECAP_TOGGLE_DEFAULTS, RECAP_PRESETS, matchingPreset } from "../data/recapViews";

/*
    Recap toggles are settings, not component state, so a reading survives leaving the page. A
    persisted battle from before they moved has no recapToggles at all, and persist replaces the
    whole settings object rather than merging it, so every write has to fill the gap.
*/

const setSettings = (settings) => useBattleStore.setState({ settings });

beforeEach(() => setSettings({ diceMode: "avg", capOverkill: false, recapToggles: { ...RECAP_TOGGLE_DEFAULTS } }));

describe("setRecapToggle", () => {
    test("flips one toggle and leaves the rest alone", () => {
        useBattleStore.getState().setRecapToggle("map", !RECAP_TOGGLE_DEFAULTS.map);

        const { recapToggles } = useBattleStore.getState().settings;
        expect(recapToggles.map).toBe(!RECAP_TOGGLE_DEFAULTS.map);
        expect(recapToggles.buffs).toBe(RECAP_TOGGLE_DEFAULTS.buffs);
    });

    test("fills in the defaults when the stored settings predate the toggles", () => {
        setSettings({ diceMode: "avg", capOverkill: false });

        useBattleStore.getState().setRecapToggle("luck", true);

        const { recapToggles } = useBattleStore.getState().settings;
        expect(recapToggles.luck).toBe(true);
        expect(Object.keys(recapToggles).sort()).toEqual(Object.keys(RECAP_TOGGLE_DEFAULTS).sort());
    });

    test("keeps the other settings", () => {
        useBattleStore.getState().setRecapToggle("map", true);

        expect(useBattleStore.getState().settings.diceMode).toBe("avg");
        expect(useBattleStore.getState().settings.capOverkill).toBe(false);
    });
});

describe("setRecapToggles", () => {
    test("takes a whole preset", () => {
        useBattleStore.getState().setRecapToggles(RECAP_PRESETS.find(p => p.id === "dice").toggles);

        const { recapToggles } = useBattleStore.getState().settings;
        expect(matchingPreset(recapToggles)).toBe("dice");
    });

    test("fills in any toggle the preset does not mention", () => {
        useBattleStore.getState().setRecapToggles({ luck: true });

        expect(Object.keys(useBattleStore.getState().settings.recapToggles).sort())
            .toEqual(Object.keys(RECAP_TOGGLE_DEFAULTS).sort());
    });
});
