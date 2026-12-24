import { describe, expect, test } from "vitest";
import { useBattleStore } from "./battleStore";
import { useGameDataStore } from "./gameDataStore";
import { character, effectNames, endRoundWith } from "./roundFixtures";

describe("actions lost to slowed and stunned", () => {
    const withCondition = effects => {
        const { char } = endRoundWith(character({ effects }));
        useBattleStore.getState().setInitiativeOrder([char]);
        return useBattleStore.getState().parties.foes[0];
    };

    test("slowed costs its value in actions and does not wear off", () => {
        const char = withCondition([{ slug: "slowed", value: 1, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([true, true, false]);
        expect(char.effects.find(e => e.slug === "slowed").value).toBe(1);
    });

    test("stunned costs its value in actions and is spent doing so", () => {
        const char = withCondition([{ slug: "stunned", value: 2, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([true, false, false]);
        expect(effectNames(char), "stunned 2 is fully paid off by losing 2 actions").toEqual([]);
    });

    test("stunned larger than a turn is only partly paid off", () => {
        const char = withCondition([{ slug: "stunned", value: 5, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([false, false, false]);
        expect(char.effects.find(e => e.slug === "stunned").value, "3 of the 5 were paid this round").toBe(2);
    });

    test("slowed and stunned do not stack, the higher value is what is lost", () => {
        //PF2e: lose the higher of the two, then stunned reduces by the actions lost
        const char = withCondition([
            { slug: "slowed", value: 1, duration: { type: "manual" } },
            { slug: "stunned", value: 2, duration: { type: "manual" } },
        ]);
        expect(char.actionsRemaining, "2 lost, not 3").toEqual([true, false, false]);
        expect(effectNames(char), "stunned is spent, slowed remains").toEqual(["slowed"]);
    });

    test("slowed higher than stunned still only reduces stunned by what was lost", () => {
        const char = withCondition([
            { slug: "slowed", value: 3, duration: { type: "manual" } },
            { slug: "stunned", value: 1, duration: { type: "manual" } },
        ]);
        expect(char.actionsRemaining).toEqual([false, false, false]);
        expect(effectNames(char)).toEqual(["slowed"]);
    });

    test("a creature with neither keeps all three actions", () => {
        expect(withCondition([]).actionsRemaining).toEqual([true, true, true]);
    });

    test("quickened hands out a fourth action", () => {
        useGameDataStore.setState({ globalEffects: [{ name: "quickened", extraActions: 1 }] });
        const char = withCondition([{ slug: "quickened", value: 1, duration: { type: "manual" } }]);
        expect(char.actionsRemaining).toEqual([true, true, true, true]);
    });

    test("quickened is granted before slowed takes an action away", () => {
        //The other order leaves this creature on two actions rather than the three PF2e gives it
        useGameDataStore.setState({ globalEffects: [{ name: "quickened", extraActions: 1 }] });
        const char = withCondition([
            { slug: "quickened", value: 1, duration: { type: "manual" } },
            { slug: "slowed", value: 1, duration: { type: "manual" } },
        ]);
        expect(char.actionsRemaining.filter(Boolean)).toHaveLength(3);
    });

    test("a quickened creature that loses the condition drops back to three", () => {
        useGameDataStore.setState({ globalEffects: [{ name: "quickened", extraActions: 1 }] });
        const char = withCondition([{ slug: "quickened", value: 1, duration: { type: "endOfRound" } }]);
        expect(char.actionsRemaining).toEqual([true, true, true]);
    });
});
