import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import Guide from "./Guide";
import ExampleBattle from "../Example/ExampleBattle";
import { DICE_MODES } from "../../data/diceModes";
import { DURATION_DEFS } from "../../data/durationDefs";

/*
    The two pages a visitor with no account can reach. Both render data owned elsewhere (the mode
    list, the duration list, a stored battle snapshot), so a smoke test is what catches the case
    where one of those moves and takes a page down with it.

    Rendered to static markup rather than into a DOM: jsdom does not currently load in this install
    (a transitive CommonJS dependency of it requires an ES module), and nothing asserted here needs
    a document. Move to @testing-library the moment that is fixed and an interaction needs testing.
*/

//Apostrophes come back escaped, and every string asserted below is written with a real one
const markup = (ui) => renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>).replaceAll("&#x27;", "'");

describe("the guide", () => {
    const html = markup(<Guide />);

    it("lists every resolution mode and every duration the app supports", () => {
        DICE_MODES.forEach(m => expect(html).toContain(m.label));
        DURATION_DEFS.forEach(d => expect(html).toContain(d.label));
    });

    it("says how damage is attributed, which is the part no other page explains", () => {
        expect(html).toContain("How damage is attributed");
    });
});

describe("the example battle page", () => {
    it("reads the stored fight and shows both sides", () => {
        const html = markup(<ExampleBattle />);
        expect(html).toContain("Lirian Vess");
        expect(html).toContain("Ogre Warcaller");
    });

    it("offers an account to a visitor without one, and the battle to a visitor with one", () => {
        const signedOut = markup(<ExampleBattle />);
        expect(signedOut).toContain("Create a free account");
        expect(signedOut).not.toContain("Load the example battle");

        const signedIn = markup(<ExampleBattle authed />);
        expect(signedIn).toContain("Load the example battle");
        expect(signedIn).not.toContain("Create a free account");
    });
});
