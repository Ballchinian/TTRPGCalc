// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { exampleBoard } from "../../../Example/exampleFight";
import { useBattleStore } from "../../../../store/battleStore";
import { useGameDataStore } from "../../../../store/gameDataStore";
import CharacterCard from "../CharacterCard";

const manual = { type: "manual" };
const hero = () => useBattleStore.getState().parties.heroes[0];
const showHeroWith = effects => {
    const { parties, initiative } = exampleBoard();
    const [first, ...others] = parties.heroes;
    useBattleStore.setState({ parties: { ...parties, heroes: [{ ...first, effects }, ...others] }, initiative, round: 1 });
    render(<CharacterCard character={hero()} />);
};

beforeEach(() => useGameDataStore.setState({ globalEffects: [{ name: "inspired-courage", defaultDuration: manual, category: "effect" }] }));
afterEach(() => {
    cleanup();
    useGameDataStore.getState().forgetAccount();
});

test("a fighter saved with the old name shows Courageous Anthem, on the badge and in its editor", () => {
    showHeroWith([{ slug: "inspired-courage", value: 1, duration: manual }]);
    fireEvent.click(screen.getByText("Courageous Anthem"));
    expect(screen.getByLabelText("Courageous Anthem level")).toBeTruthy();
    expect(screen.queryByText(/inspired-courage/)).toBeNull();
});

test("adding Courageous Anthem by its new name stores the name battles already use", () => {
    showHeroWith([]);
    fireEvent.click(screen.getByText("Add Effect"));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "anthem" } });
    fireEvent.mouseDown(screen.getByRole("option", { name: "Courageous Anthem" }));
    fireEvent.click(screen.getByText("Add"));
    expect(hero().effects.map(e => e.slug)).toEqual(["inspired-courage"]);
});

test("every other condition is shown by its own name", () => {
    showHeroWith([{ slug: "frightened", value: 2, duration: manual }]);
    expect(screen.getByText("frightened (2)")).toBeTruthy();
});
