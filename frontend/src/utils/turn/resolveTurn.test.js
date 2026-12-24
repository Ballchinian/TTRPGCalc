import { beforeEach, describe, expect, test, vi } from "vitest";
import { apiFetch } from "../../auth";
import { useBattleStore } from "../../store/battleStore";
import { useRewindStore } from "../../store/rewindStore";
import { applyPendingAction } from "./applyPendingAction";
import { resolveTurn } from "./resolveTurn";

vi.mock("../../auth", () => ({ apiFetch: vi.fn() }));

const PRONE = { slug: "prone", source: { instanceId: "p1" } };
const hero = {
    id: "h1", sourceID: "h1", name: "Brandt", side: "hero", effects: [], mapAttacks: 0, actionsRemaining: [true, true, true],
    stats: { currentHealth: 90, maxHealth: 92 },
};
const foe = { ...hero, id: "f1", sourceID: "f1", name: "Champion", side: "foe", stats: { currentHealth: 42, maxHealth: 55 } };

const battle = () => useBattleStore.getState();
const steps = () => useRewindStore.getState().steps;
const answer = (body, ok = true) => apiFetch.mockResolvedValue({ ok, json: async () => body });
const trippedOver = { updatedActiveActor: { ...hero, mapAttacks: 1, effects: [PRONE] }, log: { lines: [] } };

beforeEach(() => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    useRewindStore.getState().clearRewind();
    useBattleStore.setState({
        parties: { heroes: [hero], foes: [foe] }, round: 1, log: {}, pendingAction: null, error: "",
        target: { mode: null, activeActor: { id: "h1", side: "hero" }, selectedTargetCharacters: [foe] },
        action: { selected: "Trip", selectedType: "global_action", targetType: "single" },
        settings: { ...battle().settings, diceMode: "avg", autoActions: false, autoMAP: true, ignoreHP: false },
    });
});

describe("stepping back over an action", () => {
    test("puts back the target and everything it cost the one who took it", async () => {
        answer({ ...trippedOver, updatedTargetCharacters: [{ ...foe, stats: { ...foe.stats, currentHealth: 30 } }] });
        await resolveTurn();
        expect(battle().parties.heroes[0]).toMatchObject({ mapAttacks: 1, effects: [{ slug: "prone" }, { slug: "off-guard" }] });
        expect(battle().parties.heroes[0].actionsRemaining.filter(Boolean)).toHaveLength(2);
        expect(battle().parties.foes[0].stats.currentHealth).toBe(30);

        useRewindStore.getState().stepBack();

        expect(battle().parties).toEqual({ heroes: [hero], foes: [foe] });
        expect(steps()).toEqual([]);
    });

    test("undoes an action whose outcomes were chosen by hand in a single step", async () => {
        const outcomes = { success: [] };
        const second = { ...foe, id: "f2", name: "Ogre" };
        useBattleStore.setState({
            parties: { heroes: [hero], foes: [foe, second] },
            target: { ...battle().target, selectedTargetCharacters: [foe, second] },
        });
        answer({
            ...trippedOver, updatedTargetCharacters: [],
            pendingOutcomes: [foe, second].map(t => ({ id: t.id, side: "foe", resolvedOutcomes: outcomes })),
        });
        await resolveTurn();
        applyPendingAction("success", "f1");
        applyPendingAction("success", "f2");
        expect(battle().parties.heroes[0].mapAttacks).toBe(1);

        useRewindStore.getState().stepBack();

        expect(battle().parties).toEqual({ heroes: [hero], foes: [foe, second] });
        expect(steps()).toEqual([]);
    });

    test("works before any outcome is chosen, since the attack penalty has already changed", async () => {
        answer({
            ...trippedOver, updatedTargetCharacters: [],
            pendingOutcomes: [{ id: "f1", side: "foe", resolvedOutcomes: { success: [] } }],
        });
        await resolveTurn();

        useRewindStore.getState().stepBack();

        expect(battle().parties.heroes).toEqual([hero]);
        expect(battle().pendingAction).toBeNull();
    });

    test("an action the server refused leaves nothing to step back over", async () => {
        answer({ error: "No" }, false);
        await resolveTurn();
        expect(steps()).toEqual([]);
    });
});

describe("an action that fails", () => {
    test.each([
        ["the reason a turn was refused", { message: "Too many targets" }, "Too many targets"],
        ["the reason the request itself was refused", { error: "request entity too large" }, "request entity too large"],
        ["a general message when no reason is given", {}, "Failed to resolve action"],
    ])("shows %s", async (_, body, shown) => {
        answer(body, false);
        await resolveTurn();
        expect(battle().error).toBe(shown);
    });
});
