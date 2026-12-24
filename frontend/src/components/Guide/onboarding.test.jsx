import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import Guide from "./Guide";
import ExampleBattle from "../Example/ExampleBattle";
import { CLASS_FEATURES } from "../../data/classFeatures";
import { DICE_MODES } from "../../data/diceModes";
import { DURATION_DEFS } from "../../data/durationDefs";

const markup = (ui) => renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>).replaceAll("&#x27;", "'");

describe("the guide", () => {
    const html = markup(<Guide />);

    it("lists every resolution mode and every duration the app supports", () => {
        DICE_MODES.forEach(m => expect(html).toContain(m.label));
        DURATION_DEFS.forEach(d => expect(html).toContain(d.label));
    });

    it("explains every class option that does more than give a focus point", () => {
        const doesMore = Object.values(CLASS_FEATURES).filter(c => c.configFields || c.grantsActions);
        expect(doesMore.length).toBeGreaterThan(0);
        doesMore.forEach(c => expect(html).toContain(`<td>${c.label}</td>`));
    });

    it("links to every section it has", () => {
        const linked = [...html.matchAll(/href="#(\w+)"/g)].map(m => m[1]);
        const sections = [...html.matchAll(/ id="(\w+)"/g)].map(m => m[1]);
        expect(linked).toEqual(sections);
        expect(linked).toContain("character");
    });
});

describe("the example battle page", () => {
    it("reads the finished fight and shows both sides", () => {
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
