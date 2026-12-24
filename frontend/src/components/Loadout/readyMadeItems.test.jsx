// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useActionBuilder } from "../ActionBuilder/shared/useActionBuilder";
import { useGameDataStore } from "../../store/gameDataStore";
import ItemPickerModal from "./ItemPickerModal";
import { pickerItems } from "./pickerItems";

const OWN_FEAR = { _id: "own-fear", name: "Fear", category: "spell", targetType: "single", tradition: ["occult"] };
let saved;

const answers = {
    "/characters": () => [],
    "/actions": () => saved,
};
const answer = (url, { method } = {}) => {
    const path = url.slice(url.indexOf("/api") + "/api".length);
    if (method === "DELETE") saved = { weapons: [], spells: [] };
    return Response.json(answers[path]?.() ?? {});
};

beforeEach(() => {
    saved = { weapons: [], spells: [] };
    localStorage.clear();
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

it("explains each ready-made item in the list to pick from", async () => {
    const { spells } = useGameDataStore.getState().allItems;
    const onToggle = vi.fn();
    render(<ItemPickerModal show onHide={() => {}} title="Add spells" items={pickerItems(spells)} selectedItems={[]} onToggle={onToggle} />);

    const fireball = screen.getByRole("button", { name: /^Fireball/ });
    expect(fireball.textContent).toContain(spells.find(s => s.name === "Fireball").description);
    await userEvent.click(fireball);
    expect(onToggle).toHaveBeenCalledWith("Fireball");
});