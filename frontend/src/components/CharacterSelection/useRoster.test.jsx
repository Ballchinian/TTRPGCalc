// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useGameDataStore } from "../../store/gameDataStore";
import { useRoster } from "./useRoster";

vi.mock("../../auth", () => ({ apiFetch: vi.fn(async () => Response.json([])) }));

afterEach(() => useGameDataStore.setState({ characterList: [] }));

it("stops offering a deleted character for a fight", async () => {
    useGameDataStore.setState({ characterList: [{ _id: "a", characterName: "Mira" }, { _id: "b", characterName: "Ogre" }] });
    const { result } = renderHook(() => useRoster());
    await waitFor(() => expect(result.current).toBeTruthy());
    await act(() => result.current.remove("a"));
    expect(useGameDataStore.getState().characterList.map(c => c.characterName)).toEqual(["Ogre"]);
});
