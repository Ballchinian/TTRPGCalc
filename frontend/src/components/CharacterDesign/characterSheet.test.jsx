import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import CharacterDesign from "./CharacterDesign";
import { ABILITY_LABELS, DERIVED_STATS } from "../../utils/proficiency";

/*
    A smoke test for the character sheet: it renders a form whose numbers now come from the builder
    rather than from the fields themselves, so the case worth catching is the page going down when
    something it reads from moves.

    Rendered to static markup rather than into a DOM, as the other page tests are: jsdom does not
    load in this install. Effects do not run under a static render, which suits what is asserted
    here, because a built stat shows the build's own number during render and the effect only
    copies that number into the stats the payload is made of.
*/
const sheet = () => renderToStaticMarkup(
    <MemoryRouter initialEntries={["/character-design/newCharacterIdentifier"]}>
        <Routes>
            <Route path="/character-design/:characterID" element={<CharacterDesign />} />
        </Routes>
    </MemoryRouter>
).replaceAll("&#x27;", "'");

describe("the character sheet", () => {
    const html = sheet();

    it("asks for all six ability modifiers", () => {
        Object.values(ABILITY_LABELS).forEach(label => expect(html).toContain(`>${label}</p>`));
    });

    it("offers a rank for every stat a proficiency builds, weapons once for all three attacks", () => {
        expect(html).toContain("Weapon proficiency");
        expect(html).toContain("Melee attack");
        expect(html).toContain("Ranged attack");
        //Legendary is the last rank, so its presence means a full rank list rendered
        expect(html).toContain("Legendary");
    });

    it("shows a new character what an untrained build comes to, rather than an empty box", () => {
        //Level 1, no ability modifiers, untrained in everything: every modifier is +0 and AC is 10
        expect(html).toContain(">+0</span>");
        expect(html).toContain(">10</span>");
    });

    it("keeps a stat with no proficiency behind it as a plain field", () => {
        expect(DERIVED_STATS.health).toBeUndefined();
        expect(html).toContain("Health");
    });
});
