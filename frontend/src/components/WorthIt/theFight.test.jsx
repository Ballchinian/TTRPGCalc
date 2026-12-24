// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SignedInContext } from "../../signedIn";
import { useBattleStore } from "../../store/battleStore";
import { useGameDataStore } from "../../store/gameDataStore";
import { loadExampleBattle } from "../Example/loadExampleBattle";
import WorthItPage from "./WorthItPage";

const GOBLIN = { _id: "goblin", characterName: "Goblin", level: 1, stats: { attributes: { ac: 16, hp: 20 }, saves: { reflex: 5, will: 3, fortitude: 4 } } };

let user;
const open = (signedIn) => render(
    <SignedInContext value={signedIn}><MemoryRouter><WorthItPage /></MemoryRouter></SignedInContext>,
);
const targets = () => within(screen.getAllByRole("group", { name: "Who it hits" })[0]).getAllByRole("checkbox").map(box => box.labels[0].textContent);
const click = (name) => user.click(screen.getByRole("button", { name }));

beforeEach(() => {
    localStorage.clear();
    user = userEvent.setup();
    useBattleStore.getState().resetBattle();
    useGameDataStore.setState({ characterList: [] });
    loadExampleBattle();
});
afterEach(cleanup);

describe("changing who is in the fight", () => {
    it("takes a removed enemy out of the comparison", async () => {
        open(true);
        const before = screen.getByRole("status").textContent;
        await click("Remove Skeletal Champion");
        expect(targets()).not.toContain("Skeletal Champion");
        expect(screen.getByRole("status").textContent).not.toBe(before);
    });

    it("lets a saved character join as an enemy", async () => {
        useGameDataStore.setState({ characterList: [GOBLIN] });
        open(true);
        await click("Add enemy");
        await user.click(screen.getByRole("option", { name: "Goblin" }));
        expect(targets()).toContain("Goblin");
        expect(useBattleStore.getState().parties.foes.map(f => f.name)).toContain("Goblin");
    });

    it("can still be filled once everyone has gone", async () => {
        useGameDataStore.setState({ characterList: [GOBLIN] });
        open(true);
        await click("Clear the fight");
        await click("Remove everyone");
        expect(screen.getByRole("button", { name: "Use the example fight" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Add hero" })).toBeTruthy();
    });
});

describe("choosing what a fighter carries", () => {
    const picks = () => [...screen.getByLabelText("This action").options].map(option => option.textContent);
    const openLoadout = (name) => click(`Weapons and spells for ${name}`);

    it("offers a new spell in the comparison at once", async () => {
        open(false);
        expect(picks()).not.toContain("Lightning Bolt");
        await openLoadout("Lirian Vess");
        await click("Add spells");
        await click(/^Lightning Bolt/);
        await click("Done");
        await click("Done");
        expect(picks()).toContain("Lightning Bolt");
    });

    it("drops a compared spell once it is taken away", async () => {
        open(false);
        await openLoadout("Lirian Vess");
        await click("Remove Fear");
        await click("Done");
        expect(picks()).not.toContain("Fear");
        expect(screen.getByRole("status").textContent).toBe("Choose two actions and who they hit.");
    });

    it("counts a standing bonus in the answer", async () => {
        open(false);
        const before = screen.getByRole("status").textContent;
        await openLoadout("Lirian Vess");
        await user.click(screen.getByText("Standing bonuses"));
        await user.selectOptions(screen.getByLabelText("Bonus to"), "Spell and class DC");
        const status = screen.getByLabelText("Status");
        await user.clear(status);
        await user.type(status, "4");
        await click("Done");
        expect(screen.getByRole("status").textContent).not.toBe(before);
    });
});

describe("having nobody to add", () => {
    it("points someone without an account to signing in", () => {
        open(false);
        expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
        expect(screen.queryByRole("button", { name: "Add enemy" })).toBeNull();
    });

    it("points a new account to making a character", () => {
        open(true);
        expect(screen.getByRole("link", { name: "Make a character" }).getAttribute("href")).toBe("/character-selection");
    });
});
