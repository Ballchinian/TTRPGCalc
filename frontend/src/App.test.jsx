// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { exampleBoard } from "./components/Example/exampleFight";
import { useBattleStore } from "./store/battleStore";
//Loading every page can take longer than one test is allowed, so it happens before the first test starts
import "./App";

vi.mock("@react-oauth/google", () => ({ useGoogleLogin: () => () => {} }));

async function visit(path) {
    window.history.replaceState(null, "", path);
    vi.resetModules();
    const { default: App } = await import("./App");
    render(<App />);
}

const signedOutServer = async () => new Response(null, { status: 401 });

beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(signedOutServer));
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("a first visit without an account", () => {
    it("opens on an answer about Fear and Fireball", async () => {
        await visit("/");
        expect((await screen.findByRole("status")).textContent).toMatch(/^(Fear|Fireball) deals [\d.]+ more damage than (Fear|Fireball)\./);
        expect(screen.getByLabelText("Who is acting?").selectedOptions[0].textContent).toBe("Lirian Vess");
    });

    it("answers before the server has said who is visiting", async () => {
        vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
        await visit("/");
        expect((await screen.findByRole("status")).textContent).toContain("Fireball");
    });

    it("offers a way to sign in", async () => {
        await visit("/");
        const menu = await screen.findByRole("navigation");
        expect((await within(menu).findByRole("link", { name: "Sign in" })).getAttribute("href")).toBe("/sign-in");
    });

    it("asks for an account only on the pages that need one", async () => {
        await visit("/character-selection");
        expect(await screen.findByLabelText("Password")).toBeTruthy();
        expect(window.location.pathname).toBe("/sign-in");
    });
});

describe("a return visit", () => {
    const savedFight = (parties) => {
        useBattleStore.setState({ ...exampleBoard(), parties });
        return localStorage.getItem("battleData_v2");
    };

    it("keeps the fight that was left", async () => {
        const { heroes, foes: [ogre] } = exampleBoard().parties;
        const saved = savedFight({ heroes, foes: [ogre] });
        localStorage.setItem("battleData_v2", saved);
        await visit("/");
        await screen.findByRole("heading", { level: 1 });
        const { state } = JSON.parse(localStorage.getItem("battleData_v2"));
        expect(state.parties.foes.map(f => f.name)).toEqual([ogre.name]);
    });

    it("leaves a cleared board empty, and offers the example", async () => {
        localStorage.setItem("battleData_v2", savedFight({ heroes: [], foes: [] }));
        await visit("/");
        expect(await screen.findByRole("button", { name: "Use the example fight" })).toBeTruthy();
    });
});

describe.each(["/home", "/example-battle", "/battle-calculator", "/battle-calculator/battle-simulator/worth-it"])("the old address %s", (path) => {
    it("leads to the comparison", async () => {
        await visit(path);
        await screen.findByRole("heading", { level: 1 });
        expect(window.location.pathname).toBe("/");
    });
});

it("leads from the old builder page to the characters, where the builders are now", async () => {
    vi.stubGlobal("fetch", vi.fn(async url => Response.json(String(url).endsWith("/auth/refresh") ? { accessToken: "token" } : [])));
    await visit("/action-builder");
    expect((await screen.findByRole("link", { name: "Make a weapon" })).getAttribute("href")).toBe("/action-builder/weapon");
    expect(screen.getByRole("link", { name: "Make a spell" }).getAttribute("href")).toBe("/action-builder/spell");
});

describe.each(["/", "/guide", "/sign-in", "/register", "/reset-password/token", "/no-such-page"])("the licence notice on %s", (path) => {
    it("is folded away, and names what the licence asks for", async () => {
        await visit(path);
        const notice = await screen.findByRole("contentinfo");
        expect(within(notice).getByRole("group").open).toBe(false);
        expect(notice.textContent).toMatch(/not published or endorsed by Paizo/);
        expect(notice.textContent).toContain("This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067 and available online at various locations");
        expect(notice.textContent).toContain("All warranties are disclaimed as set forth therein.");
        expect(notice.textContent).toMatch(/based on the following Licensed Material:.*Pathfinder Player Core © 2023 Paizo Inc\./);
        expect(notice.textContent).toMatch(/please credit us as follows:/);
        expect(notice.textContent).toMatch(/Reserved Material elements in this product include/);
        expect(notice.textContent).toMatch(/no Expressly Designated Licensed Material/);
    });
});

it("shows the licence notice on the signed-in pages too", async () => {
    vi.stubGlobal("fetch", vi.fn(async url => Response.json(String(url).endsWith("/auth/refresh") ? { accessToken: "token" } : [])));
    await visit("/character-selection");
    await screen.findByRole("link", { name: "Make a weapon" });
    expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
});
