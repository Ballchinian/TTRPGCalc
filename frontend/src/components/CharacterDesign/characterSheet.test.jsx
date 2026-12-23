import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import CharacterDesign from "./CharacterDesign";
import { ABILITY_LABELS, DERIVED_STATS } from "../../utils/proficiency";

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
        Object.values(ABILITY_LABELS).forEach(label => expect(html).toContain(`>${label}</label>`));
    });

    it("offers a rank for every stat a proficiency builds, weapons once for all three attacks", () => {
        expect(html).toContain("Weapon proficiency");
        expect(html).toContain("Melee attack");
        expect(html).toContain("Ranged attack");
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
