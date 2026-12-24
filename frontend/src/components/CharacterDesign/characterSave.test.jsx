// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { readBattleSession, writeBattleSession } from "../../utils/battleSession";
import { formFromCharacter } from "./characterForm";
import { useCharacterSave } from "./useCharacterSave";

const VALEROS = { _id: "valeros", characterName: "Valeros", level: 5, stats: { attributes: { ac: 22, hp: 70 } } };
const ARSENAL = { selectedWeapons: ["Longsword"], selectedSpells: ["Fear"], offensiveBonuses: { toHit: 1 } };

beforeEach(() => {
    writeBattleSession({ valeros: ARSENAL });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(VALEROS)));
});
afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

it("keeps the weapons, spells and bonuses chosen for a character when its sheet is saved", async () => {
    const onSaved = vi.fn();
    const sheet = { form: formFromCharacter(VALEROS), roster: [VALEROS], setRoster: () => {}, loadedPayload: "" };
    const { result } = renderHook(() => useCharacterSave({ characterID: "valeros", isNew: false, sheet, onSaved }));
    await act(() => result.current.save());
    expect(onSaved).toHaveBeenCalledOnce();
    expect(readBattleSession().valeros).toEqual(ARSENAL);
});
