// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useActionBuilder } from "../ActionBuilder/shared/useActionBuilder";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import ItemPickerModal from "./ItemPickerModal";
import { useCalculatorData } from "./useCalculatorData";

const OWN_FEAR = { _id: "own-fear", name: "Fear", category: "spell", targetType: "single", tradition: ["occult"] };
let saved;
let characters;

const answers = {
    "/characters": () => characters,
    "/actions": () => saved,
};
const answer = (url, { method } = {}) => {
    const path = url.slice(url.indexOf("/api") + "/api".length);
    if (method === "DELETE") saved = { weapons: [], spells: [] };
    return Response.json(answers[path]?.() ?? {});
};

beforeEach(() => {
    saved = { weapons: [], spells: [] };
    characters = [];
    localStorage.clear();
    useBattleStore.getState().resetBattle();
    vi.stubGlobal("fetch", vi.fn(async (url, options) => answer(String(url), options)));
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const fearInStore = () => useGameDataStore.getState().allItems.spells.filter(s => s.name === "Fear").map(s => s._id);

describe("ready-made items in the game data", () => {
    it("are there for a player who has saved nothing", async () => {
        await useGameDataStore.getState().fetchGameData();
        expect(fearInStore()).toEqual(["library:Fear"]);
        expect(useGameDataStore.getState().spellData.map(s => s.name)).toContain("Fireball");
    });

    it("give way to a player's own item, and come back once it is deleted", async () => {
        saved = { weapons: [], spells: [OWN_FEAR] };
        await useGameDataStore.getState().refreshItems();
        expect(fearInStore()).toEqual(["own-fear"]);

        const setup = { category: "spell", blank: { name: "" }, fromSaved: action => action, toPayload: () => ({ errors: {}, payload: null }) };
        const { result } = renderHook(() => useActionBuilder(setup));
        act(() => result.current.open(OWN_FEAR));
        await act(() => result.current.remove());
        await waitFor(() => expect(fearInStore()).toEqual(["library:Fear"]));
    });
});

describe("picking a ready-made item", () => {
    it("explains each one in the list", async () => {
        const { result } = renderHook(() => useCalculatorData());
        await waitFor(() => expect(result.current.spells.length).toBeGreaterThan(0));
        const onToggle = vi.fn();
        render(<ItemPickerModal show onHide={() => {}} title="Add Spell" items={result.current.spells} selectedItems={[]} onToggle={onToggle} />);

        const fireball = screen.getByRole("button", { name: /^Fireball/ });
        expect(fireball.textContent).toContain(result.current.spells.find(s => s.name === "Fireball").description);
        await userEvent.click(fireball);
        expect(onToggle).toHaveBeenCalledWith("Fireball");
    });

    it("keeps the choices of everyone on the board, and forgets those of deleted characters", async () => {
        characters = [{ _id: "sheet-1", characterName: "Valeros" }];
        useBattleStore.setState(({ parties }) => ({ parties: { ...parties, heroes: [{ id: "h1", sourceID: "on-the-board", effects: [], stats: {} }] } }));
        writeBattleSession({ "sheet-1": {}, "on-the-board": { selectedSpells: ["Fear"] }, deleted: {} });
        const { result } = renderHook(() => useCalculatorData());
        await waitFor(() => expect(result.current.characters).toHaveLength(1));
        expect(Object.keys(readBattleSession()).sort()).toEqual(["on-the-board", "sheet-1"]);
    });
});