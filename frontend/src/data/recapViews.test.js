import { describe, test, expect } from "vitest";
import { RECAP_PRESETS, TOGGLE_KEYS, TOGGLE_GROUPS, matchingPreset } from "./recapViews";

/*
    The preset name is what the toggle row says the reading is, so it has to be exact: a preset that
    quietly leaves a key out would report itself as active while showing something else.
*/

describe("presets", () => {
    test("every preset sets every toggle", () => {
        RECAP_PRESETS.forEach(preset => {
            expect(Object.keys(preset.toggles).sort()).toEqual([...TOGGLE_KEYS].sort());
        });
    });

    test("each preset matches itself and nothing else", () => {
        RECAP_PRESETS.forEach(preset => {
            expect(matchingPreset(preset.toggles)).toBe(preset.id);
        });
    });

    test("no toggle appears in two groups", () => {
        const keys = TOGGLE_GROUPS.flatMap(g => g.toggles.map(t => t.key));
        expect(new Set(keys).size).toBe(keys.length);
    });
});

describe("matchingPreset", () => {
    test("reports nothing once a toggle is moved off a preset", () => {
        const preset = RECAP_PRESETS[0];
        const adjusted = { ...preset.toggles, map: !preset.toggles.map };

        expect(matchingPreset(adjusted)).toBeNull();
    });

    test("reads a missing key as off rather than as a mismatch", () => {
        const dice = RECAP_PRESETS.find(p => p.id === "dice");
        const withoutOffKeys = Object.fromEntries(Object.entries(dice.toggles).filter(([, on]) => on));

        expect(matchingPreset(withoutOffKeys)).toBe("dice");
    });
});
