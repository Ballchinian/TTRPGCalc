// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SignedInContext } from "../../../signedIn";
import { useDndStore } from "../../../store/dndStore";
import { useGameStore } from "../../../store/gameStore";
import { loadExampleBattle } from "../../Example/loadExampleBattle";
import PathfinderOnly from "../PathfinderOnly";
import WorthItPage from "../WorthItPage";

let user;
const open = (page = <WorthItPage />) => render(<SignedInContext value={false}><MemoryRouter>{page}</MemoryRouter></SignedInContext>);
const answer = () => screen.getByRole("status").textContent;
const choose = (game) => user.click(screen.getByRole("radio", { name: game }));
const pick = (name) => user.selectOptions(screen.getByLabelText("This action"), name);
const targets = () => within(screen.getAllByRole("group", { name: /^Who it|^Target/ })[0]);
const boxes = () => targets().queryAllByRole("checkbox");
const namesOf = (inputs) => inputs.map(input => input.labels[0].textContent);

beforeEach(() => {
    localStorage.clear();
    user = userEvent.setup();
    useGameStore.setState(useGameStore.getInitialState());
    useDndStore.setState(useDndStore.getInitialState());
    loadExampleBattle();
});
afterEach(cleanup);

describe("switching games", () => {
    it("opens on Pathfinder, and comes back to the same answer", async () => {
        open();
        const before = answer();
        expect(before).toContain("Fear");
        await choose("D&D");
        expect(answer()).toMatch(/Hold Person/);
        await choose("Pathfinder");
        expect(answer()).toBe(before);
    });

    it("remembers the choice for the next visit", async () => {
        open();
        await choose("D&D");
        expect(JSON.parse(localStorage.getItem("game_v1")).state).toEqual({ game: "dnd" });
    });

    it("says what D&D can't do yet, there and on the pages that use Pathfinder", async () => {
        open();
        await choose("D&D");
        expect(screen.getByText(/aren't available in D&D yet/)).toBeTruthy();
        cleanup();
        open(<PathfinderOnly />);
        expect(screen.getByText(/This page uses Pathfinder rules/)).toBeTruthy();
    });
});

describe("choosing in D&D", () => {
    beforeEach(() => {
        useGameStore.setState({ game: "dnd" });
        open();
    });

    it("aims Hold Person only at humanoids, one more for each level above 2", async () => {
        expect(targets().queryByLabelText("Ogre")).toBeNull();
        expect(targets().getAllByRole("radio").length).toBeGreaterThan(0);
        await user.selectOptions(screen.getAllByLabelText("Cast at")[0], "Level 3");
        await user.click(targets().getByLabelText("Bandit Captain"));
        expect(namesOf(boxes().filter(box => box.checked))).toEqual(["Knight", "Bandit Captain"]);
        expect(boxes().filter(box => !box.checked).every(box => box.disabled)).toBe(true);
        await user.selectOptions(screen.getAllByLabelText("Cast at")[0], "Level 2");
        expect(namesOf(targets().getAllByRole("radio").filter(radio => radio.checked))).toEqual(["Knight"]);
    });

    it("starts Bless on the party", async () => {
        await user.selectOptions(screen.getByLabelText("Who is acting?"), "Maren the Cleric");
        await pick("Bless");
        expect(namesOf(boxes().filter(box => box.checked))).toEqual(["Orla the Wizard", "Garrick the Fighter", "Maren the Cleric"]);
    });

    it("tells two of the same enemy apart, and stops at six", async () => {
        await user.click(screen.getByRole("button", { name: "Add Ogre" }));
        expect(screen.getByRole("button", { name: "Remove Ogre 2" })).toBeTruthy();
        await user.click(screen.getByRole("button", { name: "Add Bandit" }));
        await user.click(screen.getByRole("button", { name: "Add Bandit" }));
        expect(screen.queryByRole("button", { name: "Add Bandit" })).toBeNull();
    });

    it("asks for a target again once the only one has gone", async () => {
        await user.click(screen.getByRole("button", { name: "Remove Knight" }));
        expect(answer()).toBe("Choose two actions and who they hit.");
    });

    it("lets each fighter attack only as often as the rules allow", () => {
        const [fighter, ...foes] = screen.getAllByLabelText("Times a turn").map(select => select.options.length);
        expect([fighter, ...foes]).toEqual([2, 2, 2]);
    });
});
