// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SearchbarToggle from "./searchbarToggle";

const ACTIONS = ["Demoralize", "Strike", "Trip"];

let onSelect;
beforeEach(() => {
    onSelect = vi.fn();
    render(<SearchbarToggle placeholder="Search actions..." list={ACTIONS} onSelect={onSelect} onBlur={() => {}} />);
});
afterEach(cleanup);

const shown = () => screen.queryAllByRole("option").map(option => option.textContent);

it("lists everything there is to pick before anything is typed", () => {
    expect(shown()).toEqual(ACTIONS);
});

it("narrows the list to what is typed", async () => {
    await userEvent.type(screen.getByRole("combobox"), "tri");
    expect(shown()).toEqual(["Strike", "Trip"]);
});

it("picks from the untouched list with the keyboard", async () => {
    await userEvent.type(screen.getByRole("combobox"), "{ArrowDown}{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("Strike");
});
