import { beforeEach, describe, expect, test, vi } from "vitest";
import { apiFetch } from "../../auth";
import { useBattleStore } from "../../store/battleStore";
import { resolveTurn } from "./resolveTurn";

vi.mock("../../auth", () => ({ apiFetch: vi.fn() }));

const hero = {
    id: "h1", sourceID: "h1", name: "Brandt", side: "hero", effects: [], offGuardSources: [], mapAttacks: 0,
    turnEndedRound: null, actionsRemaining: [true, false, false], stats: { currentHealth: 90, maxHealth: 92 },
};
const foe = { ...hero, id: "f1", sourceID: "f1", name: "Champion", side: "foe" };

const battle = () => useBattleStore.getState();
const actor = () => battle().parties.heroes[0];

async function act(before, after, settings = {}) {
    const acting = { ...hero, ...before };
    useBattleStore.setState({
        parties: { heroes: [acting], foes: [foe] }, round: 1, log: {}, pendingAction: null, error: "", persistCheckResults: [],
        initiative: { order: [acting, foe], turnIndex: 0 },
        target: { mode: null, activeActor: { id: "h1", side: "hero", sourceID: "h1" }, selectedTargetCharacters: [foe] },
        action: { selected: "Trip", selectedType: "global_action", targetType: "single" },
        settings: { ...battle().settings, diceMode: "avg", autoActions: false, autoMAP: true, ignoreHP: false, ...settings },
    });
    apiFetch.mockResolvedValue({ ok: true, json: async () => ({
        updatedActiveActor: { ...acting, ...after }, updatedTargetCharacters: [foe], log: { lines: [] },
    }) });
    await resolveTurn();
}

beforeEach(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} }));

describe("spending the last action", () => {
    const frightened = value => ({ slug: "frightened", value, duration: { type: "decrement" } });
    //No d20 reaches DC 21, so it never burns out
    const burning = { slug: "persistent fire", value: 5, damageType: "fire", duration: { type: "flatCheck", dc: 21 } };

    test("ends the turn after the action, so frightened steps down and persistent damage lands", async () => {
        await act({ effects: [frightened(2), burning] }, {});
        expect(battle().initiative.turnIndex).toBe(1);
        expect(actor().effects.find(e => e.slug === "frightened").value).toBe(1);
        expect(actor().stats.currentHealth).toBe(85);
        expect(actor().turnEndedRound, "the round end must not tick it again").toBe(1);
    });

    test("leaves the turn open while there are actions left", async () => {
        await act({ effects: [frightened(2)], actionsRemaining: [true, true, false] }, {});
        expect(battle().initiative.turnIndex).toBe(0);
        expect(actor().effects[0].value).toBe(2);
    });
});
