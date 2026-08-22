import { test, expect } from "vitest";
import { parsePathbuilder } from "./pathbuilderImport";

//A minimal but representative Pathbuilder "build" object covering the fields the parser reads.
const sampleBuild = {
    name: "Test Hero",
    class: "Swashbuckler",
    level: 5,
    keyability: "dex",
    abilities: { str: 14, dex: 18, con: 12, int: 10, wis: 10, cha: 16 },
    proficiencies: { fortitude: 4, reflex: 6, will: 4, perception: 4, athletics: 4, acrobatics: 6, classDC: 6 },
    attributes: { ancestryhp: 8, classhp: 10, bonushp: 0, bonushpPerLevel: 0 },
    armor: [{ worn: true, res: "resilient" }],
    spellCasters: [],
    specials: ["Braggart"],
    acTotal: { acTotal: 22 },
    weapons: [
        { name: "rapier", attack: 13, die: "d6", str: "striking", damageType: "p", pot: 1, damageBonus: 5 },
    ],
};

test("parsePathbuilder: maps top-level identity and final totals", () => {
    const { characterName, flatStats, classOption } = parsePathbuilder(sampleBuild);
    expect(characterName).toBe("Test Hero");
    expect(flatStats.ac).toBe(22);              //taken verbatim from Pathbuilder
    expect(classOption.feature).toBe("swashbuckler");
});

test("parsePathbuilder: adds the Speed bonus to the ancestry Speed, and omits Speed it was not given", () => {
    const walker = { ...sampleBuild, attributes: { ...sampleBuild.attributes, speed: 25, speedBonus: 5 } };
    expect(parsePathbuilder(walker).flatStats.speed).toBe(30);
    //An export with no Speed leaves the key off, so the sheet's own default stands rather than 0
    expect("speed" in parsePathbuilder(sampleBuild).flatStats).toBe(false);
});

test("parsePathbuilder: derives HP from its components (ancestry + class*level + con*level)", () => {
    //8 + 10*5 + 0 + 0 + con(+1)*5 = 63
    expect(parsePathbuilder(sampleBuild).flatStats.health).toBe(63);
});

test("parsePathbuilder: computes saves/perception by the PF2e trained formula (level + prof + ability)", () => {
    const { flatStats } = parsePathbuilder(sampleBuild);
    expect(flatStats.reflex).toBe(15);              //5 + 6 + dex(+4)
    expect(flatStats.fortitude).toBe(10);           //5 + 4 + con(+1)
    expect(flatStats.skills.perception).toBe(9);    //5 + 4 + wis(0)
});

test("parsePathbuilder: falls back to the martial class DC when there is no spellcaster", () => {
    //10 + level(5) + classDC prof(6) + key ability dex(+4) = 25
    expect(parsePathbuilder(sampleBuild).flatStats.dc).toBe(25);
});

test("parsePathbuilder: reads the resilient rune rank off worn armour", () => {
    expect(parsePathbuilder(sampleBuild).flatStats.resilient).toBe(1);
});

test("parsePathbuilder: splits the potency rune out of the imported attack bonus", () => {
    //attack 13 includes a +1 potency rune; strHit stores the bonus without it so the rune stays visible
    expect(parsePathbuilder(sampleBuild).flatStats.strHit).toBe(12);
});

test("parsePathbuilder: swaps Intelligence into the attack bonus for Devise a Stratagem", () => {
    //strHit 12 was built from the better of str(+2) and dex(+4); int is +0, so 12 - 4 + 0 = 8
    expect(parsePathbuilder(sampleBuild).flatStats.intHit).toBe(8);
});

test("parsePathbuilder: builds weapon descriptors (group guess, damage type, striking dice)", () => {
    const [weapon] = parsePathbuilder(sampleBuild).weapons;
    expect(weapon.group).toBe("sword");        //rapier guessed as a sword
    expect(weapon.damageType).toBe("Piercing"); //"p" code
    expect(weapon.diceRolled).toBe(6);          //d6
    expect(weapon.striking).toBe(1);            //striking rune = 2 dice total = +1 extra die
    expect(weapon.potency).toBe(1);
});

test("parsePathbuilder: accepts the full { success, build } API wrapper", () => {
    const wrapped = parsePathbuilder({ success: true, build: sampleBuild });
    expect(wrapped.characterName).toBe("Test Hero");
});

test("parsePathbuilder: rejects payloads that aren't a Pathbuilder export", () => {
    expect(() => parsePathbuilder({})).toThrow(/Pathbuilder export/);
    expect(() => parsePathbuilder(null)).toThrow();
});

test("parsePathbuilder: hands the sheet's builder Pathbuilder's ranks", () => {
    const { builder } = parsePathbuilder(sampleBuild);
    expect(builder.proficiencies.reflex).toBe("master");        //stored as the bonus 6
    expect(builder.proficiencies.perception).toBe("expert");
    expect(builder.proficiencies.dc).toBe("master");            //the class DC, with no spellcaster
    expect(builder.dcAbility).toBe("dex");                      //the class's key ability
    //Nothing in this export says what they can swing, so no weapon rank comes back
    expect(builder.proficiencies.attack).toBe("untrained");
});

test("parsePathbuilder: the builder owns only the stats it reproduces exactly", () => {
    const { builder } = parsePathbuilder(sampleBuild);
    //Saves, skills and the DC are worked out from ranks on both sides, so they match by construction
    expect(builder.derivedStats).toContain("reflex");
    expect(builder.derivedStats).toContain("acrobatics");
    expect(builder.derivedStats).toContain("dc");
    //The rapier's attack total and the final AC are numbers no rank on this sheet reaches, so they
    //stay as Pathbuilder shipped them rather than being quietly rebuilt into something smaller
    expect(builder.derivedStats).not.toContain("strHit");
    expect(builder.derivedStats).not.toContain("ac");
});

test("parsePathbuilder: reads the AC breakdown when the export carries one", () => {
    const armoured = {
        ...sampleBuild,
        proficiencies: { ...sampleBuild.proficiencies, light: 4 },
        armor: [{ worn: true, res: "resilient", prof: "light" }],
        //acProfBonus is Pathbuilder's level + rank in one number; the rank is read off the armour
        //it is worn with instead, so only the capped ability and the item bonus are taken from here
        acTotal: { acTotal: 24, acProfBonus: 9, acAbilityBonus: 3, acItemBonus: 2 },
    };
    const { builder, flatStats } = parsePathbuilder(armoured);
    expect(builder.armour).toEqual({ bonus: 2, dexCap: 3 });
    expect(builder.proficiencies.ac).toBe("expert");
    //10 + level 5 + expert 4 + capped dex 3 + item 2 is the 24 Pathbuilder shipped, so AC is built
    expect(flatStats.ac).toBe(24);
    expect(builder.derivedStats).toContain("ac");
});

test("parsePathbuilder: builds the attack bonus from ranks when there is no weapon to read one off", () => {
    const unarmed = {
        ...sampleBuild,
        proficiencies: { ...sampleBuild.proficiencies, martial: 4 },
        weapons: [],
    };
    const { flatStats, builder } = parsePathbuilder(unarmed);
    expect(flatStats.strHit).toBe(11);   //5 + expert 4 + str(+2)
    expect(flatStats.dexHit).toBe(13);   //5 + expert 4 + dex(+4)
    expect(builder.derivedStats).toContain("strHit");
});

test("parsePathbuilder: carries all six ability modifiers, not just Strength", () => {
    const { flatStats } = parsePathbuilder(sampleBuild);
    expect(flatStats.str).toBe(2);
    expect(flatStats.dex).toBe(4);
    expect(flatStats.con).toBe(1);
    expect(flatStats.cha).toBe(3);
});
