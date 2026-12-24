// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SignedInContext } from "../../signedIn";
import { useDndStore } from "../../store/dndStore";
import { useGameStore } from "../../store/gameStore";
import { useHouseRulesStore } from "../../store/houseRulesStore";
import { useWorthStore } from "../../store/worthStore";
import { loadExampleBattle } from "../Example/loadExampleBattle";
import WorthItPage from "./WorthItPage";

let user;
const open = () => render(<SignedInContext value={false}><MemoryRouter><WorthItPage /></MemoryRouter></SignedInContext>);
const answer = () => screen.getByRole("status").textContent;
const choose = (game) => user.click(screen.getByRole("radio", { name: game }));
const setRule = (label, value) => user.selectOptions(screen.getByLabelText(label), value);

beforeEach(() => {
    localStorage.clear();
    user = userEvent.setup();
    for (const store of [useGameStore, useDndStore, useWorthStore, useHouseRulesStore]) store.setState(store.getInitialState());
    loadExampleBattle();
    open();
});
afterEach(cleanup);

it("starts each game on its own usual rules, folded away", async () => {
    expect(screen.getByText("House rules").closest("details").open).toBe(false);
    expect(screen.getByLabelText("A critical hit").value).toBe("total");
    await choose("D&D");
    expect(screen.getByLabelText("A critical hit").value).toBe("dice");
    expect(screen.getByLabelText("Flanking").value).toBe("off");
});

it("changes the Pathfinder answer, and back again", async () => {
    const before = answer();
    await setRule("Beating armour by 10", "false");
    expect(answer()).not.toBe(before);
    expect(screen.getByText("House rules (1 changed)")).toBeTruthy();
    await setRule("Beating armour by 10", "true");
    expect(answer()).toBe(before);
    expect(screen.getByText("House rules")).toBeTruthy();
});

it("changes the D&D answer without touching Pathfinder's", async () => {
    const pathfinder = answer();
    await choose("D&D");
    const before = answer();
    await setRule("Flanking", "advantage");
    expect(answer()).not.toBe(before);
    await choose("Pathfinder");
    expect(answer()).toBe(pathfinder);
    expect(screen.getByText("House rules")).toBeTruthy();
});
