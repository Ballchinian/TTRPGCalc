import { describe, it, expect } from "vitest";
import { buildCharacterPayload, buildClassConfig, formFromCharacter } from "./characterForm";

/*
    The dice a class option holds are typed as text and saved as numbers. Whatever was typed has to
    come back, or a heal loses the part of it that is not a die.
*/
const clericForm = (fontHealDice) => ({
    ...formFromCharacter({ characterName: "Cleric", classOption: { feature: "cleric" } }),
    ...(fontHealDice && { classConfig: { fontHealDice } }),
});
const save = (form) => buildCharacterPayload(form).classOption.config.fontHealDice;
const reopen = (fontHealDice) => formFromCharacter({
    characterName: "Cleric", classOption: { feature: "cleric", config: { fontHealDice } },
}).classConfig.fontHealDice;

describe("class dice on the character sheet", () => {
    it("offers a new cleric the two action Heal of 1d8+8", () => {
        expect(buildClassConfig("cleric").fontHealDice).toBe("1d8+8");
    });

    it("saves the +8 of an untouched Divine Font", () => {
        expect(save(clericForm())).toEqual({ numRolled: 1, diceRolled: 8, modifier: 8 });
    });

    it.each(["1d8+8", "3d8+24", "2d8-1", "1d8", "2d8+1d4+3"])("gives %s back when the sheet is reopened", (typed) => {
        expect(reopen(save(clericForm(typed)))).toBe(typed);
    });

    it("reads dice saved without a bonus as plain dice", () => {
        expect(reopen({ numRolled: 1, diceRolled: 8 })).toBe("1d8");
    });
});
